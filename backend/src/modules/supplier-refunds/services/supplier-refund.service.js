import { Op } from "sequelize";
import Decimal from "decimal.js";

import {
  sequelize,
  Order,
  Delivery,
  DeliveryAdjustment,
  SupplierRefund,
  User,
} from "../../../models/index.js";

import ApiError from "../../../utils/ApiError.js";

async function refreshDeliveryResolution(deliveryId, transaction) {
  const delivery = await Delivery.findByPk(deliveryId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

  if (!delivery) {
    throw new ApiError(404, "Delivery record not found.");
  }

  const adjustments = await DeliveryAdjustment.findAll({
    where: { delivery_id: deliveryId },
    transaction,
  });

  const totals = {
    replacement_for_damaged: 0,
    replacement_for_missing: 0,
    refund_for_damaged: 0,
    refund_for_missing: 0,
  };

  for (const adjustment of adjustments) {
    totals[adjustment.type] += Number(adjustment.quantity);
  }

  const damagedResolved =
    totals.replacement_for_damaged + totals.refund_for_damaged;

  const missingResolved =
    totals.replacement_for_missing + totals.refund_for_missing;

  const hasOutstanding =
    damagedResolved < Number(delivery.quantity_damaged) ||
    missingResolved < Number(delivery.quantity_missing);

  const refundAdjustments = adjustments.filter(
    (item) => item.type.startsWith("refund_")
  );

  let allRefundsReceived = true;

  for (const adjustment of refundAdjustments) {
    const receipts = await SupplierRefund.findAll({
      where: {
        delivery_adjustment_id: adjustment.id,
      },
      attributes: ["amount"],
      transaction,
    });

    const received = receipts.reduce(
      (total, receipt) => total.plus(receipt.amount),
      new Decimal(0)
    );

    if (received.lessThan(adjustment.refund_amount)) {
      allRefundsReceived = false;
      break;
    }
  }

  let shortfallResolution = "none";

  if (hasOutstanding) {
    shortfallResolution = "awaiting_supplier";
  } else if (refundAdjustments.length > 0) {
    shortfallResolution = allRefundsReceived
      ? "refunded"
      : "awaiting_supplier";
  }

  await delivery.update(
    { shortfall_resolution: shortfallResolution },
    { transaction }
  );

  return delivery;
}

export async function recordSupplierRefund(orderId, data, adminUser) {
  return sequelize.transaction(async (transaction) => {
    // Lock the order to serialize refund recordings for this order.
    const order = await Order.findByPk(orderId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!order) {
      throw new ApiError(404, "Order not found.");
    }

    if (order.status === "cancelled") {
      throw new ApiError(
        400,
        "Supplier refunds for cancelled orders require a separate cancellation reconciliation."
      );
    }

    const amount = new Decimal(data.amount);

    if (!amount.isFinite() || amount.lessThanOrEqualTo(0)) {
      throw new ApiError(400, "Enter a valid refund amount.");
    }

    let adjustment = null;
    let delivery = null;

    if (data.delivery_adjustment_id) {
      adjustment = await DeliveryAdjustment.findByPk(
        data.delivery_adjustment_id,
        {
          transaction,
          lock: transaction.LOCK.UPDATE,
        }
      );

      if (!adjustment) {
        throw new ApiError(404, "Delivery adjustment not found.");
      }

      if (!adjustment.type.startsWith("refund_")) {
        throw new ApiError(
          400,
          "Supplier receipts can only be linked to refund adjustments."
        );
      }

      delivery = await Delivery.findOne({
        where: {
          id: adjustment.delivery_id,
          order_id: order.id,
        },
        transaction,
      });

      if (!delivery) {
        throw new ApiError(
          400,
          "This delivery adjustment does not belong to the selected order."
        );
      }

      const previousRefunds = await SupplierRefund.findAll({
        where: {
          delivery_adjustment_id: adjustment.id,
        },
        attributes: ["amount"],
        transaction,
      });

      const receivedTotal = previousRefunds.reduce(
        (total, refund) => total.plus(refund.amount),
        new Decimal(0)
      );

      const expectedRefund = new Decimal(adjustment.refund_amount);
      const remaining = expectedRefund.minus(receivedTotal);

      if (amount.greaterThan(remaining)) {
        throw new ApiError(
          400,
          `The remaining expected supplier refund is NGN ${Decimal.max(remaining, 0).toFixed(2)}.`
        );
      }
    }

    const refund = await SupplierRefund.create(
      {
        order_id: order.id,
        delivery_adjustment_id: adjustment?.id || null,
        amount: amount.toFixed(2),
        method: data.method,
        reference: data.reference?.trim() || null,
        received_at: new Date(`${data.received_at}T00:00:00.000Z`),
        notes: data.notes || null,
        recorded_by: adminUser.id,
      },
      { transaction }
    );

    if (delivery) {
      await refreshDeliveryResolution(delivery.id, transaction);
    }

    return SupplierRefund.findByPk(refund.id, {
      include: [
        {
          model: DeliveryAdjustment,
          as: "deliveryAdjustment",
        },
        {
          model: User,
          as: "recordedBy",
          attributes: ["id", "full_name", "email"],
        },
      ],
      transaction,
    });
  });
}

export async function listSupplierRefunds(orderId) {
  const order = await Order.findByPk(orderId);

  if (!order) {
    throw new ApiError(404, "Order not found.");
  }

  const refunds = await SupplierRefund.findAll({
    where: { order_id: orderId },
    include: [
      {
        model: DeliveryAdjustment,
        as: "deliveryAdjustment",
      },
      {
        model: User,
        as: "recordedBy",
        attributes: ["id", "full_name", "email"],
      },
    ],
    order: [["received_at", "DESC"], ["createdAt", "DESC"]],
  });

  const totalReceived = refunds.reduce(
    (total, refund) => total.plus(refund.amount),
    new Decimal(0)
  );

  return {
    order,
    refunds,
    summary: {
      number_of_receipts: refunds.length,
      total_received: totalReceived.toFixed(2),
    },
  };
}