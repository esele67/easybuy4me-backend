import Decimal from "decimal.js";
import { Op } from "sequelize";

import {
  sequelize,
  Delivery,
  DeliveryAdjustment,
  DeliveryFeePayment,
  GroupMember,
  Contribution,
  User,
  Order,
  PurchasingGroup,
} from "../../../models/index.js";
import ApiError from "../../../utils/ApiError.js";
import {
  announceFeeConfirmed,
  announceFeeSet,
  completeOrder,
  pickupAddress,
  safeNotify,
} from "./delivery-fee.service.js";

const deliveryIncludes = [
  {
    model: GroupMember,
    as: "groupMember",
    include: [
      { model: PurchasingGroup, as: "group" },
      { model: User, as: "user", attributes: ["id", "role", "profile_picture_url"] },
    ],
  },
  {
    model: Order,
    as: "order",
  },
  {
    model: DeliveryAdjustment,
    as: "adjustments",
    include: [
      {
        model: User,
        as: "recordedBy",
        attributes: ["id", "full_name", "email", "profile_picture_url"],
      },
    ],
  },
  {
    model: User,
    as: "agent",
    attributes: ["id", "full_name", "email", "phone", "profile_picture_url"],
  },
  {
    model: User,
    as: "feeConfirmedBy",
    attributes: ["id", "full_name"],
  },
];

// Payment attempts are for administrators only.
const adminIncludes = [
  ...deliveryIncludes,
  { model: User, as: "receiptConfirmedBy", attributes: ["id", "full_name"] },
  {
    model: DeliveryFeePayment,
    as: "feePayments",
    separate: true,
    attributes: [
      "id",
      "delivery_id",
      "amount",
      "reference",
      "status",
      "channel",
      "paid_at",
      "problem",
      "createdAt",
    ],
    order: [["id", "DESC"]],
  },
];

async function getDelivery(deliveryId, transaction, lock = false) {
  const delivery = await Delivery.findByPk(deliveryId, {
    transaction,
    ...(lock ? { lock: transaction.LOCK.UPDATE } : {}),
  });

  if (!delivery) {
    throw new ApiError(404, "Delivery record not found.");
  }

  return delivery;
}

async function verifyOwnership(delivery, userId, transaction) {
  const membership = await GroupMember.findByPk(
    delivery.group_member_id,
    { transaction }
  );

  if (!membership || Number(membership.user_id) !== Number(userId)) {
    throw new ApiError(403, "You cannot access this delivery.");
  }

  return membership;
}

export async function getMyDeliveries(user) {
  const memberships = await GroupMember.findAll({
    where: { user_id: user.id },
    attributes: ["id"],
  });

  const membershipIds = memberships.map((item) => item.id);

  if (!membershipIds.length) return [];

  return Delivery.findAll({
    where: { group_member_id: membershipIds },
    include: deliveryIncludes,
    order: [["createdAt", "DESC"]],
  });
}

export async function getAssignedDeliveries(userId) {
  return Delivery.findAll({
    where: { agent_id: userId },
    include: deliveryIncludes,
    order: [["createdAt", "DESC"]],
  });
}

const feeFilters = {
  unpaid: { fee_status: "unpaid" },
  paid: { fee_status: "paid", fee_confirmed_at: null },
  confirmed: { fee_status: "paid", fee_confirmed_at: { [Op.ne]: null } },
};

export async function listDeliveries(query, fee, issues) {
  const where = {};

  if (query.status) where.status = query.status;
  if (query.method) where.method = query.method;
  if (Object.hasOwn(feeFilters, fee)) Object.assign(where, feeFilters[fee]);

  // Resolved complaints: there is a history, and nothing is open now.
  if (issues === "resolved") {
    where.issue_history = { [Op.ne]: null };
    where.status = { [Op.ne]: "issue_reported" };
  }

  const page = query.page || 1;
  const limit = query.limit || 20;

  const { rows, count } = await Delivery.findAndCountAll({
    where,
    include: adminIncludes,
    order: [[issues || query.status === "issue_reported" ? "updatedAt" : "createdAt", "DESC"]],
    limit,
    offset: (page - 1) * limit,
    distinct: true,
  });

  return {
    deliveries: rows,
    open_issues: await Delivery.count({ where: { status: "issue_reported" } }),
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
}

export async function getDeliveryById(deliveryId, user) {
  const delivery = await Delivery.findByPk(deliveryId, {
    include: ["admin", "super_admin"].includes(user.role)
      ? adminIncludes
      : deliveryIncludes,
  });

  if (!delivery) throw new ApiError(404, "Delivery record not found.");

  if (["member", "group_leader"].includes(user.role)) {
    await verifyOwnership(delivery, user.id);
  }

  if (
    user.role === "delivery_agent" &&
    Number(delivery.agent_id) !== Number(user.id)
  ) {
    throw new ApiError(403, "This delivery is not assigned to you.");
  }

  return delivery;
}

export async function chooseDeliveryMethod(deliveryId, data, user) {
  return sequelize.transaction(async (transaction) => {
    const delivery = await getDelivery(deliveryId, transaction, true);
    await verifyOwnership(delivery, user.id, transaction);

    if (delivery.status !== "pending") {
      throw new ApiError(
        400,
        "Delivery method can only be changed while delivery is pending."
      );
    }

    await delivery.update(
      {
        method: data.method,
        method_chosen: true,
        delivery_address:
          data.method === "delivery" ? data.delivery_address : null,
        recipient_phone:
          data.method === "delivery"
            ? data.recipient_phone
            : delivery.recipient_phone,
      },
      { transaction }
    );

    return Delivery.findByPk(delivery.id, {
      include: deliveryIncludes,
      transaction,
    });
  });
}

export async function recordDeliveryAdjustment(deliveryId, data, user) {
  return sequelize.transaction(async (transaction) => {
    const delivery = await getDelivery(deliveryId, transaction, true);

    if (delivery.status !== "pending") {
      throw new ApiError(
        400,
        "Supplier adjustments can only be recorded while delivery is pending."
      );
    }

    const adjustments = await DeliveryAdjustment.findAll({
      where: { delivery_id: delivery.id },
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

    const damaged = Number(delivery.quantity_damaged);
    const missing = Number(delivery.quantity_missing);

    const limits = {
      replacement_for_damaged: damaged,
      replacement_for_missing: missing,
      refund_for_damaged: damaged,
      refund_for_missing: missing,
    };

    const oppositeType = data.type.startsWith("replacement_")
      ? data.type.replace("replacement_", "refund_")
      : data.type.replace("refund_", "replacement_");

    const alreadyResolved = totals[data.type] + totals[oppositeType];

    if (alreadyResolved + data.quantity > limits[data.type]) {
      throw new ApiError(
        400,
        "This adjustment exceeds the outstanding damaged or missing quantity."
      );
    }

    const isRefund = data.type.startsWith("refund_");
    let memberRefundAmount = new Decimal(0);

    if (data.type === "refund_for_missing") {
      const membership = await GroupMember.findByPk(
        delivery.group_member_id,
        {
          transaction,
          lock: transaction.LOCK.UPDATE,
        }
      );

      if (!membership || Number(membership.quantity) <= 0) {
        throw new ApiError(
          400,
          "Unable to calculate the member refund for this delivery."
        );
      }

      const unitPrice = new Decimal(membership.amount_due).div(
        membership.quantity
      );

      memberRefundAmount = unitPrice.mul(data.quantity);
    } else if (data.type === "refund_for_damaged") {
      memberRefundAmount = new Decimal(data.member_refund_amount);
    }

    const adjustment = await DeliveryAdjustment.create(
      {
        delivery_id: delivery.id,
        type: data.type,
        quantity: data.quantity,

        // Expected refund from the supplier.
        refund_amount: isRefund
          ? new Decimal(data.refund_amount).toFixed(2)
          : "0.00",

        // Approved refund owed to the member.
        member_refund_amount: memberRefundAmount.toFixed(2),

        supplier_reference: data.supplier_reference || null,
        notes: data.notes || null,
        recorded_by: user.id,
      },
      { transaction }
    );

    const updatedTotals = {
      ...totals,
      [data.type]: totals[data.type] + data.quantity,
    };

    const damagedResolved =
      updatedTotals.replacement_for_damaged +
      updatedTotals.refund_for_damaged;

    const missingResolved =
      updatedTotals.replacement_for_missing +
      updatedTotals.refund_for_missing;

    const hasOutstanding =
      damagedResolved < damaged || missingResolved < missing;

    const hasRefund =
      updatedTotals.refund_for_damaged > 0 ||
      updatedTotals.refund_for_missing > 0;

    await delivery.update(
      {
        shortfall_resolution:
          hasOutstanding || hasRefund
            ? "awaiting_supplier"
            : "none",
      },
      { transaction }
    );

    return {
      adjustment,
      delivery: await Delivery.findByPk(delivery.id, {
        include: deliveryIncludes,
        transaction,
      }),
    };
  });
}

export async function recordMemberRefund(
  deliveryId,
  adjustmentId,
  data,
  user
) {
  return sequelize.transaction(async (transaction) => {
    const delivery = await getDelivery(deliveryId, transaction, true);

    const adjustment = await DeliveryAdjustment.findOne({
      where: {
        id: adjustmentId,
        delivery_id: delivery.id,
      },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!adjustment) {
      throw new ApiError(404, "Delivery adjustment not found.");
    }

    if (
      !["refund_for_missing", "refund_for_damaged"].includes(
        adjustment.type
      )
    ) {
      throw new ApiError(
        400,
        "Member refunds can only be recorded for refund adjustments."
      );
    }

    const approvedAmount = new Decimal(
      adjustment.member_refund_amount || 0
    );

    if (approvedAmount.lte(0)) {
      throw new ApiError(
        400,
        "No member refund has been approved for this adjustment."
      );
    }

    const existingRefunds = await Contribution.findAll({
      where: {
        delivery_adjustment_id: adjustment.id,
        type: "refund",
        status: "confirmed",
      },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    const alreadyRefunded = existingRefunds.reduce(
      (total, contribution) =>
        total.plus(contribution.amount),
      new Decimal(0)
    );

    const refundAmount = new Decimal(data.amount);
    const remainingAmount = approvedAmount.minus(alreadyRefunded);

    if (refundAmount.gt(remainingAmount)) {
      throw new ApiError(
        400,
        `Refund exceeds the outstanding approved amount of ${remainingAmount.toFixed(2)}.`
      );
    }

    const reference = data.reference?.trim() || null;

    const referenceKey = reference
      ? `member_refund:${data.method}:${reference.toLowerCase()}`
          .replace(/\s+/g, "")
          .slice(0, 100)
      : null;

    if (referenceKey) {
      const duplicate = await Contribution.findOne({
        where: { reference_key: referenceKey },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (duplicate) {
        throw new ApiError(
          409,
          "This refund transaction reference has already been recorded."
        );
      }
    }

    const contribution = await Contribution.create(
      {
        group_member_id: delivery.group_member_id,
        delivery_adjustment_id: adjustment.id,
        type: "refund",
        reason: "shortfall",
        amount: refundAmount.toFixed(2),
        method: data.method,
        reference,
        reference_key: referenceKey,
        payment_date: data.payment_date,
        notes: data.notes || null,

        // Admin records this only after the actual transfer.
        status: "confirmed",
        submitted_by: user.id,
        verified_by: user.id,
        verified_at: new Date(),
      },
      { transaction }
    );

    const totalRefunded = alreadyRefunded.plus(refundAmount);
    const outstandingRefund = approvedAmount.minus(totalRefunded);

    return {
      contribution,
      adjustment,
      refund_summary: {
        approved_amount: approvedAmount.toFixed(2),
        previously_refunded: alreadyRefunded.toFixed(2),
        amount_refunded_now: refundAmount.toFixed(2),
        total_refunded: totalRefunded.toFixed(2),
        outstanding_amount: outstandingRefund.toFixed(2),
        fully_refunded: outstandingRefund.isZero(),
      },
    };
  });
}

export async function recordGoodsReceived(deliveryId, data) {
  return sequelize.transaction(async (transaction) => {
    const delivery = await getDelivery(deliveryId, transaction, true);

    if (delivery.status !== "pending") {
      throw new ApiError(
        400,
        "Goods can only be recorded while delivery is pending."
      );
    }

    if (
      Number(delivery.quantity_received) > 0 ||
      Number(delivery.quantity_damaged) > 0 ||
      Number(delivery.quantity_missing) > 0
    ) {
      throw new ApiError(
        400,
        "Initial goods receipt has already been recorded."
      );
    }

    if (data.quantity_received > Number(delivery.quantity_expected)) {
      throw new ApiError(
        400,
        "Received quantity cannot exceed the expected quantity."
      );
    }

    const quantityMissing =
      Number(delivery.quantity_expected) - data.quantity_received;

    await delivery.update(
      {
        quantity_received: data.quantity_received,
        quantity_damaged: data.quantity_damaged,
        quantity_missing: quantityMissing,
        shortfall_resolution:
          quantityMissing > 0 || data.quantity_damaged > 0
            ? "awaiting_supplier"
            : "none",
      },
      { transaction }
    );

    return Delivery.findByPk(delivery.id, {
      include: deliveryIncludes,
      transaction,
    });
  });
}

export async function updateDeliveryFee(deliveryId, amount) {
  const { delivery, announce } = await sequelize.transaction(async (transaction) => {
    const delivery = await getDelivery(deliveryId, transaction, true);

    if (["completed", "cancelled", "issue_reported"].includes(delivery.status)) {
      throw new ApiError(400, "This delivery can no longer be changed.");
    }

    const fee = Number(amount);

    if (!Number.isFinite(fee) || fee < 0) {
      throw new ApiError(400, "Enter a valid delivery fee.");
    }

    const unchanged = fee === Number(delivery.delivery_fee);

    if (delivery.fee_status === "paid") {
      if (!unchanged) {
        throw new ApiError(400, "A paid delivery fee cannot be changed.");
      }
      return { delivery, announce: false };
    }

    if (unchanged && delivery.fee_status === "unpaid") {
      return { delivery, announce: false };
    }

    await delivery.update(
      {
        delivery_fee: fee.toFixed(2),
        fee_status: fee === 0 ? "none" : "unpaid",
        fee_reference: null,
        fee_paid_at: null,
      },
      { transaction }
    );

    return { delivery, announce: fee > 0 };
  });

  if (announce) await announceFeeSet(delivery.id);

  return delivery;
}

// Goods must all be accounted for before anything is promised to the member.
async function assertCanMarkReady(delivery, transaction) {
  if (!delivery.method_chosen) {
    throw new ApiError(400, "The member must choose a delivery method first.");
  }

  const adjustments = await DeliveryAdjustment.findAll({
    where: { delivery_id: delivery.id },
    transaction,
  });

  const replaced = adjustments
    .filter((item) => item.type.startsWith("replacement_"))
    .reduce((sum, item) => sum + Number(item.quantity), 0);

  const usableQuantity =
    Number(delivery.quantity_received) -
    Number(delivery.quantity_damaged) +
    replaced;

  if (usableQuantity !== Number(delivery.quantity_expected)) {
    throw new ApiError(
      400,
      "Delivery cannot move on until all expected units have been received in good condition or replaced."
    );
  }
}

/**
 * Admin's operational confirmation of a fee Paystack has ALREADY verified.
 * It never marks anything as paid. A home delivery goes straight out for
 * delivery; a pickup becomes ready for collection.
 */
export async function confirmDeliveryFee(deliveryId, admin) {
  await sequelize.transaction(async (transaction) => {
    const delivery = await getDelivery(deliveryId, transaction, true);
    const order = await Order.findByPk(delivery.order_id, { transaction });

    if (
      ["completed", "cancelled", "issue_reported"].includes(delivery.status) ||
      order.status === "cancelled"
    ) {
      throw new ApiError(400, "This delivery can no longer be changed.");
    }

    const pending = delivery.status === "pending";
    // Confirmed earlier but never moved on (fees paid before this workflow).
    const confirmedEarlier = Boolean(delivery.fee_confirmed_at);

    if (confirmedEarlier && !pending) {
      throw new ApiError(409, "This delivery fee is already confirmed.");
    }

    if (delivery.fee_status !== "paid") {
      throw new ApiError(400, "The delivery fee has not been paid.");
    }

    if (!confirmedEarlier) {
      const verified = await DeliveryFeePayment.findOne({
        where: {
          delivery_id: delivery.id,
          reference: delivery.fee_reference,
          status: "success",
        },
        transaction,
      });

      if (!verified) {
        throw new ApiError(
          400,
          "There is no verified Paystack payment for this delivery fee."
        );
      }
    }

    if (pending) await assertCanMarkReady(delivery, transaction);

    let status = delivery.status;
    if (delivery.method === "delivery") status = "out_for_delivery";
    else if (pending) status = "ready";

    await delivery.update(
      {
        status,
        ...(confirmedEarlier
          ? {}
          : { fee_confirmed_at: new Date(), fee_confirmed_by: admin.id }),
      },
      { transaction }
    );
  });

  await announceFeeConfirmed(deliveryId);

  return Delivery.findByPk(deliveryId, { include: adminIncludes });
}

/**
 * Admin closes a complaint. "retry" hands it back to the customer to confirm;
 * "completed" is for a problem that has genuinely been sorted out. The
 * original complaint stays in the history either way.
 */
export async function resolveDeliveryIssue(deliveryId, { outcome, note }, admin) {
  const { userId, groupId, number } = await sequelize.transaction(
    async (transaction) => {
      const delivery = await getDelivery(deliveryId, transaction, true);
      const history = delivery.issue_history;
      const open = history.at(-1);

      if (delivery.status !== "issue_reported" || !open || open.resolved_at) {
        throw new ApiError(409, "There is no open issue on this delivery.");
      }

      const resolver = await User.findByPk(admin.id, {
        attributes: ["full_name"],
        transaction,
      });
      const now = new Date();
      let status = "completed";
      if (outcome === "retry") {
        status = delivery.method === "pickup" ? "ready" : "out_for_delivery";
      }

      await delivery.update(
        {
          status,
          ...(status === "completed" ? { completed_at: now } : {}),
          issue_history: [
            ...history.slice(0, -1),
            {
              ...open,
              outcome,
              resolution: note,
              resolved_at: now.toISOString(),
              resolved_by: admin.id,
              resolved_by_name: resolver?.full_name || null,
            },
          ],
        },
        { transaction }
      );
      if (status === "completed") {
        await completeOrder(delivery.order_id, transaction);
      }

      const member = await GroupMember.findByPk(delivery.group_member_id, {
        transaction,
      });

      return {
        userId: member?.user_id,
        groupId: member?.group_id,
        number: history.length,
      };
    }
  );

  await safeNotify(userId, {
    groupId,
    title: "Your delivery issue has been resolved",
    message:
      outcome === "retry"
        ? "We have looked into your report. Please open My deliveries and confirm once you receive your goods."
        : "We have resolved your report and marked your delivery completed. Open My deliveries for details.",
    key: `delivery-issue-resolved:${deliveryId}:${number}`,
  });

  return Delivery.findByPk(deliveryId, { include: adminIncludes });
}

export async function assignDeliveryAgent(deliveryId, agentId) {
  return sequelize.transaction(async (transaction) => {
    const delivery = await getDelivery(deliveryId, transaction, true);

    if (delivery.method !== "delivery") {
      throw new ApiError(
        400,
        "A delivery agent can only be assigned to home deliveries."
      );
    }

    if (delivery.status === "completed" || delivery.status === "cancelled") {
      throw new ApiError(400, "This delivery can no longer be assigned.");
    }

    const agent = await User.findByPk(agentId, { transaction });

    if (
      !agent ||
      agent.role !== "delivery_agent" ||
      agent.status !== "active"
    ) {
      throw new ApiError(400, "Select an active delivery agent.");
    }

    await delivery.update({ agent_id: agent.id }, { transaction });

    return delivery;
  });
}

// The only manual moves left: Admin readying a FREE pickup, and an assigned
// agent completing a home delivery. Everything else happens through fee
// confirmation, the customer, or issue resolution.
export async function updateDeliveryStatus(deliveryId, status, user) {
  const delivery = await sequelize.transaction(async (transaction) => {
    const delivery = await getDelivery(deliveryId, transaction, true);

    if (user.role === "delivery_agent") {
      if (Number(delivery.agent_id) !== Number(user.id)) {
        throw new ApiError(403, "This delivery is not assigned to you.");
      }

      if (status !== "completed" || delivery.status !== "out_for_delivery") {
        throw new ApiError(
          400,
          "Only a delivery that is out for delivery can be completed."
        );
      }
    } else if (status !== "ready" || delivery.method !== "pickup") {
      throw new ApiError(400, "This status now changes automatically.");
    } else {
      if (delivery.status !== "pending") {
        throw new ApiError(400, "Only a waiting pickup can be marked ready.");
      }

      if (delivery.fee_status !== "none") {
        throw new ApiError(400, "Confirm the delivery fee payment instead.");
      }

      await assertCanMarkReady(delivery, transaction);
    }

    await delivery.update(
      {
        status,
        ...(status === "completed" ? { completed_at: new Date() } : {}),
      },
      { transaction }
    );
    if (status === "completed") {
      await completeOrder(delivery.order_id, transaction);
    }

    return Delivery.findByPk(delivery.id, {
      include: deliveryIncludes,
      transaction,
    });
  });

  if (status === "ready") {
    await safeNotify(delivery.groupMember?.user_id, {
      groupId: delivery.groupMember?.group_id,
      title: "Your order is ready for collection",
      message: `Collect it on any weekday. Pickup address: ${pickupAddress(delivery.order)}`,
      key: `delivery-pickup-ready:${delivery.id}`,
    });
  }

  return delivery;
}
