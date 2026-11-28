import {
  sequelize,
  Delivery,
  DeliveryAdjustment,
  GroupMember,
  User,
  Order,
  PurchasingGroup,
} from "../../../models/index.js";
import ApiError from "../../../utils/ApiError.js";

const deliveryIncludes = [
  {
    model: GroupMember,
    as: "groupMember",
    include: [
      {
        model: PurchasingGroup,
        as: "group",
      },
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
        attributes: ["id", "full_name", "email"],
      },
    ],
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

export async function listDeliveries(query) {
  const where = {};

  if (query.status) where.status = query.status;
  if (query.method) where.method = query.method;

  const page = query.page || 1;
  const limit = query.limit || 20;

  const { rows, count } = await Delivery.findAndCountAll({
    where,
    include: deliveryIncludes,
    order: [["createdAt", "DESC"]],
    limit,
    offset: (page - 1) * limit,
    distinct: true,
  });

  return {
    deliveries: rows,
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
    include: deliveryIncludes,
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

    // Get all previous supplier adjustments for this delivery.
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
      refund_for_damaged: damaged,
      replacement_for_missing: missing,
      refund_for_missing: missing,
    };

    const alreadyResolved =
      totals[data.type] +
      (data.type.startsWith("replacement_")
        ? totals[data.type.replace("replacement_", "refund_")]
        : totals[data.type.replace("refund_", "replacement_")]);

    if (alreadyResolved + data.quantity > limits[data.type]) {
      throw new ApiError(
        400,
        "This adjustment exceeds the outstanding damaged or missing quantity."
      );
    }

    const isRefund = data.type.startsWith("refund_");

    const adjustment = await DeliveryAdjustment.create(
      {
        delivery_id: delivery.id,
        type: data.type,
        quantity: data.quantity,
        refund_amount: isRefund
          ? Number(data.refund_amount).toFixed(2)
          : "0.00",
        supplier_reference: data.supplier_reference || null,
        notes: data.notes || null,
        recorded_by: user.id,
      },
      { transaction }
    );

    // Recalculate supplier resolution status.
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
        shortfall_resolution: hasOutstanding
          ? "awaiting_supplier"
          : hasRefund
            ? "refunded"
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
  return sequelize.transaction(async (transaction) => {
    const delivery = await getDelivery(deliveryId, transaction, true);

    if (delivery.status === "completed" || delivery.status === "cancelled") {
      throw new ApiError(400, "This delivery can no longer be changed.");
    }

    const fee = Number(amount);

    if (!Number.isFinite(fee) || fee < 0) {
      throw new ApiError(400, "Enter a valid delivery fee.");
    }

    if (delivery.fee_status === "paid" && fee !== Number(delivery.delivery_fee)) {
      throw new ApiError(
        400,
        "A paid delivery fee cannot be changed."
      );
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

    return delivery;
  });
}

export async function confirmDeliveryFee(deliveryId, reference) {
  return sequelize.transaction(async (transaction) => {
    const delivery = await getDelivery(deliveryId, transaction, true);

    if (Number(delivery.delivery_fee) <= 0) {
      throw new ApiError(400, "This delivery has no fee to confirm.");
    }

    if (delivery.fee_status === "paid") {
      throw new ApiError(400, "This delivery fee is already confirmed.");
    }

    await delivery.update(
      {
        fee_status: "paid",
        fee_reference: reference,
        fee_paid_at: new Date(),
      },
      { transaction }
    );

    return delivery;
  });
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

export async function updateDeliveryStatus(deliveryId, status, user) {
  return sequelize.transaction(async (transaction) => {
    const delivery = await getDelivery(deliveryId, transaction, true);

    if (user.role === "delivery_agent") {
      if (Number(delivery.agent_id) !== Number(user.id)) {
        throw new ApiError(403, "This delivery is not assigned to you.");
      }

      if (status !== "completed") {
        throw new ApiError(
          403,
          "Delivery agents can only complete assigned deliveries."
        );
      }
    }

    if (status === "ready") {
      if (!delivery.method_chosen) {
        throw new ApiError(
          400,
          "The member must choose a delivery method first."
        );
      }

      const adjustments = await DeliveryAdjustment.findAll({
        where: { delivery_id: delivery.id },
        transaction,
      });

      const replacementDamaged = adjustments
        .filter((item) => item.type === "replacement_for_damaged")
        .reduce((sum, item) => sum + Number(item.quantity), 0);

      const replacementMissing = adjustments
        .filter((item) => item.type === "replacement_for_missing")
        .reduce((sum, item) => sum + Number(item.quantity), 0);

      const usableQuantity =
        Number(delivery.quantity_received) -
        Number(delivery.quantity_damaged) +
        replacementDamaged +
        replacementMissing;

      if (usableQuantity !== Number(delivery.quantity_expected)) {
        throw new ApiError(
          400,
          "Delivery cannot be marked ready until all expected units have been received in good condition or replaced."
        );
      }

      if (!["none", "paid"].includes(delivery.fee_status)) {
        throw new ApiError(
          400,
          "The delivery fee must be confirmed first."
        );
      }

      if (delivery.status !== "pending") {
        throw new ApiError(
          400,
          "Only pending deliveries can be marked ready."
        );
      }
    } else if (status === "out_for_delivery") {
      if (
        delivery.method !== "delivery" ||
        delivery.status !== "ready" ||
        !delivery.agent_id
      ) {
        throw new ApiError(
          400,
          "A ready home delivery with an assigned agent is required."
        );
      }
    } else if (status === "completed") {
      const validPickup =
        delivery.method === "pickup" && delivery.status === "ready";

      const validHomeDelivery =
        delivery.method === "delivery" &&
        delivery.status === "out_for_delivery";

      if (!validPickup && !validHomeDelivery) {
        throw new ApiError(
          400,
          "Delivery must be ready for pickup or out for delivery before completion."
        );
      }
    } else {
      throw new ApiError(400, "Invalid delivery status transition.");
    }

    await delivery.update(
      {
        status,
        ...(status === "completed" ? { completed_at: new Date() } : {}),
      },
      { transaction }
    );

    return Delivery.findByPk(delivery.id, {
      include: deliveryIncludes,
      transaction,
    });
  });
}