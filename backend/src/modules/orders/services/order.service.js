

import Decimal from "decimal.js";

import {
  sequelize,
  Order,
  PurchasingGroup,
  GroupMember,
  Contribution,
  Product,
  User,
  Delivery,
} from "../../../models/index.js";

import ApiError from "../../../utils/ApiError.js";

const orderIncludes = [
  {
    model: PurchasingGroup,
    as: "group",
    include: [
      {
        model: Product,
        as: "product",
      },
    ],
  },
  {
    model: User,
    as: "placedBy",
    attributes: ["id", "full_name", "email"],
  },
];

export async function createOrder(groupId, data, adminUser) {
  return sequelize.transaction(async (transaction) => {
    const group = await PurchasingGroup.findByPk(groupId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!group) {
      throw new ApiError(404, "Purchasing group not found.");
    }

    if (group.status !== "open") {
      throw new ApiError(
        400,
        "An order can only be placed for an open purchasing group."
      );
    }

    const existingOrder = await Order.findOne({
      where: { group_id: group.id },
      transaction,
    });

    if (existingOrder) {
      throw new ApiError(
        409,
        "An order already exists for this purchasing group."
      );
    }

    const members = await GroupMember.findAll({
      where: {
        group_id: group.id,
        status: "active",
      },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (members.length === 0) {
      throw new ApiError(
        400,
        "This group has no active members."
      );
    }

    const quantityOrdered = members.reduce(
      (total, member) => total + Number(member.quantity),
      0
    );

  if (quantityOrdered !== Number(group.target_quantity)) {
  throw new ApiError(
    400,
    `The group must have exactly ${group.target_quantity} units before ordering. Currently, it has ${quantityOrdered}.`
  );
}

    // Every active member must have fully confirmed their payment.
    for (const member of members) {
      const confirmedPayments = await Contribution.findAll({
        where: {
          group_member_id: member.id,
          type: "payment",
          status: "confirmed",
        },
        attributes: ["amount"],
        transaction,
      });

      const confirmedTotal = confirmedPayments.reduce(
        (total, payment) => total.plus(payment.amount),
        new Decimal(0)
      );

      const amountDue = new Decimal(member.amount_due);

      if (confirmedTotal.lessThan(amountDue)) {
        const outstanding = amountDue.minus(confirmedTotal);

        throw new ApiError(
          400,
          `Member ${member.full_name} has an outstanding payment of NGN ${outstanding.toFixed(2)}.`
        );
      }

      if (confirmedTotal.greaterThan(amountDue)) {
        throw new ApiError(
          400,
          `Member ${member.full_name} has an overpayment that must be resolved before ordering.`
        );
      }
    }

    const expectedTotalCost = new Decimal(group.bulk_price)
      .mul(quantityOrdered);

    const actualTotalCost = new Decimal(data.actual_total_cost);

    if (
      !actualTotalCost.isFinite() ||
      actualTotalCost.lessThanOrEqualTo(0)
    ) {
      throw new ApiError(400, "Enter a valid actual supplier cost.");
    }

    const order = await Order.create(
      {
        group_id: group.id,
        reference: data.reference || null,
        supplier_name: data.supplier_name,
        supplier_contact: data.supplier_contact || null,
        quantity_ordered: quantityOrdered,
        expected_total_cost: expectedTotalCost.toFixed(2),
        actual_total_cost: actualTotalCost.toFixed(2),
        status: "placed",
        expected_delivery_date: data.expected_delivery_date || null,
        pickup_location: data.pickup_location,
        choice_deadline: data.choice_deadline || null,
        received_at: null,
        reconciled_at: null,
        reconciliation_note: null,
        placed_by: adminUser.id,
        notes: data.notes || null,
      },
      { transaction }
    );

    await group.update(
      { status: "ordered" },
      { transaction }
    );

        // Automatically create one delivery record for each active member.
    const deliveryRecords = members.map((member) => ({
      order_id: order.id,
      group_member_id: member.id,
      quantity_expected: member.quantity,
      quantity_received: 0,
      quantity_damaged: 0,
      quantity_missing: 0,
      shortfall_resolution: "none",
      method: "pickup",
      method_chosen: false,
      delivery_address: null,
      recipient_phone: member.phone || null,
      delivery_fee: "0.00",
      fee_status: "none",
      status: "pending",
    }));

    await Delivery.bulkCreate(deliveryRecords, {
      transaction,
    });

    return Order.findByPk(order.id, {
      include: orderIncludes,
      transaction,
    });
  });
}

export async function listOrders(query) {
  const page = query.page || 1;
  const limit = query.limit || 20;

  const where = {};

  if (query.status) {
    where.status = query.status;
  }

  const { rows, count } = await Order.findAndCountAll({
    where,
    include: orderIncludes,
    order: [["createdAt", "DESC"]],
    limit,
    offset: (page - 1) * limit,
  });

  return {
    orders: rows,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
}

export async function getOrder(orderId) {
  const order = await Order.findByPk(orderId, {
    include: orderIncludes,
  });

  if (!order) {
    throw new ApiError(404, "Order not found.");
  }

  return order;
}

export async function updateOrderStatus(orderId, data) {
  return sequelize.transaction(async (transaction) => {
    const order = await Order.findByPk(orderId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!order) {
      throw new ApiError(404, "Order not found.");
    }

    if (order.status === "completed" || order.status === "cancelled") {
      throw new ApiError(
        400,
        "This order can no longer be updated."
      );
    }

    const allowedTransitions = {
      placed: ["processing", "cancelled"],
      processing: ["shipped", "cancelled"],
      shipped: ["received", "cancelled"],
      received: ["completed"],
    };

    if (!allowedTransitions[order.status]?.includes(data.status)) {
      throw new ApiError(
        400,
        `An order cannot move from ${order.status} to ${data.status}.`
      );
    }

    const updates = {
      status: data.status,
    };

    if (data.status === "received") {
      updates.received_at = new Date();
    }

  

  

    await order.update(updates, { transaction });

    if (data.status === "cancelled") {
      await PurchasingGroup.update(
        { status: "cancelled" },
        {
          where: { id: order.group_id },
          transaction,
        }
      );
    }

    return Order.findByPk(order.id, {
      include: orderIncludes,
      transaction,
    });
  });
}
