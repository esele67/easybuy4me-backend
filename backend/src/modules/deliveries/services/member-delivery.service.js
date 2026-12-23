import {
  sequelize,
  Delivery,
  DeliveryFeePayment,
  GroupMember,
  Order,
  Product,
  PurchasingGroup,
  User,
} from "../../../models/index.js";
import ApiError from "../../../utils/ApiError.js";
import {
  completeOrder,
  confirmationMessage,
  pickupAddress,
  safeNotify,
  safeNotifyAdmins,
} from "./delivery-fee.service.js";

const include = (userId) => [
  {
    model: GroupMember,
    as: "groupMember",
    where: { user_id: userId },
    include: [
      {
        model: PurchasingGroup,
        as: "group",
        include: [{ model: Product, as: "product" }],
      },
    ],
  },
  { model: Order, as: "order" },
  { model: User, as: "agent", attributes: ["full_name", "phone"] },
  {
    model: DeliveryFeePayment,
    as: "feePayments",
    separate: true,
    attributes: ["id", "delivery_id", "reference", "status"],
    order: [["id", "DESC"]],
  },
];

const isOpen = (delivery) =>
  ["ready", "out_for_delivery"].includes(delivery.status);

// Whether the owner may confirm receipt or report a problem right now.
function canRespond(delivery, order) {
  const dispatched =
    delivery.method === "pickup"
      ? delivery.status === "ready"
      : delivery.status === "out_for_delivery";

  return (
    dispatched &&
    delivery.fee_status !== "unpaid" &&
    Boolean(order.group_member_id) &&
    order.status !== "cancelled"
  );
}

// Only what a member needs: no supplier fields, admin notes or staff emails.
function toMemberView(delivery) {
  const { order, groupMember: member, agent } = delivery;
  const { group } = member;
  const onTheWay =
    delivery.method === "delivery" &&
    ["out_for_delivery", "issue_reported"].includes(delivery.status);

  return {
    id: delivery.id,
    status: delivery.status,
    method: delivery.method,
    method_chosen: delivery.method_chosen,
    quantity_expected: delivery.quantity_expected,
    delivery_address: delivery.delivery_address,
    recipient_phone: delivery.recipient_phone,
    delivery_fee: delivery.delivery_fee,
    fee_status: delivery.fee_status,
    fee_reference: delivery.fee_reference,
    fee_paid_at: delivery.fee_paid_at,
    fee_confirmed_at: delivery.fee_confirmed_at,
    can_pay:
      delivery.fee_status === "unpaid" &&
      Number(delivery.delivery_fee) > 0 &&
      !["completed", "cancelled"].includes(delivery.status) &&
      Boolean(order.group_member_id) &&
      order.status !== "cancelled",
    latest_payment: delivery.feePayments?.[0]
      ? {
          reference: delivery.feePayments[0].reference,
          status: delivery.feePayments[0].status,
        }
      : null,
    pickup_address: delivery.method === "pickup" ? pickupAddress(order) : null,
    can_respond: canRespond(delivery, order),
    received_confirmed_at: delivery.received_confirmed_at,
    // Staff names and ids stay on the admin side.
    issues: delivery.issue_history.map((issue) => ({
      description: issue.description,
      reported_at: issue.reported_at,
      resolved_at: issue.resolved_at || null,
      resolution: issue.resolution || null,
    })),
    instructions:
      delivery.fee_confirmed_at && isOpen(delivery)
        ? confirmationMessage(delivery.method, order)
        : null,
    completed_at: delivery.completed_at,
    createdAt: delivery.createdAt,
    can_choose:
      delivery.status === "pending" &&
      delivery.fee_status !== "paid" &&
      Boolean(order.group_member_id) &&
      order.status !== "cancelled",
    agent: onTheWay && agent ? { full_name: agent.full_name, phone: agent.phone } : null,
    order: {
      id: order.id,
      reference: order.reference,
      status: order.status,
      pickup_location: order.pickup_location,
      expected_delivery_date: order.expected_delivery_date,
      createdAt: order.createdAt,
    },
    groupMember: {
      full_name: member.full_name,
      quantity: member.quantity,
      group_id: group.id,
      group: {
        name: group.name,
        product: group.product
          ? { name: group.product.name, image_url: group.product.image_url }
          : null,
      },
    },
  };
}

export async function listMyDeliveries(userId) {
  const records = await Delivery.findAll({
    include: include(userId),
    order: [["createdAt", "DESC"]],
  });
  const deliveries = records.map(toMemberView);
  const count = (test) => deliveries.filter(test).length;

  return {
    deliveries,
    summary: {
      total: deliveries.length,
      pending: count((d) => d.status === "pending"),
      ready_for_pickup: count((d) => d.status === "ready" && d.method === "pickup"),
      out_for_delivery: count((d) => d.status === "out_for_delivery"),
      issue_reported: count((d) => d.status === "issue_reported"),
      completed: count((d) => d.status === "completed"),
    },
  };
}

export async function getMyDelivery(deliveryId, userId) {
  const record = await Delivery.findOne({
    where: { id: deliveryId },
    include: include(userId),
  });
  if (!record) throw new ApiError(404, "Delivery record not found.");
  return toMemberView(record);
}

export async function chooseMethod(deliveryId, data, userId) {
  await sequelize.transaction(async (transaction) => {
    const delivery = await Delivery.findByPk(deliveryId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    const member =
      delivery && (await GroupMember.findByPk(delivery.group_member_id, { transaction }));
    if (!member || Number(member.user_id) !== Number(userId)) {
      throw new ApiError(404, "Delivery record not found.");
    }

    const order = await Order.findByPk(delivery.order_id, { transaction });
    if (delivery.status !== "pending" || order.status === "cancelled") {
      throw new ApiError(400, "The method can no longer be changed.");
    }
    if (delivery.fee_status === "paid") {
      throw new ApiError(400, "The delivery fee is already paid. Contact an admin to change this.");
    }

    const home = data.method === "delivery";
    await delivery.update(
      {
        method: data.method,
        method_chosen: true,
        delivery_address: home ? data.delivery_address : null,
        recipient_phone: home ? data.recipient_phone : member.phone,
        // An unpaid HOME delivery fee no longer applies after switching to
        // pickup. A fee Admin set for a pickup order stays.
        ...(!home && delivery.method === "delivery"
          ? { delivery_fee: "0.00", fee_status: "none" }
          : {}),
      },
      { transaction }
    );
  });

  return getMyDelivery(deliveryId, userId);
}

// Locks ONE delivery and checks it belongs to this user, so a confirmation can
// never touch anyone else's record, even in the same group.
async function lockOwnDelivery(deliveryId, userId, transaction) {
  const delivery = await Delivery.findByPk(deliveryId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  const member =
    delivery && (await GroupMember.findByPk(delivery.group_member_id, { transaction }));

  if (!member || Number(member.user_id) !== Number(userId)) {
    throw new ApiError(404, "Delivery record not found.");
  }

  const order = await Order.findByPk(delivery.order_id, { transaction });

  if (delivery.status === "completed") {
    throw new ApiError(409, "This delivery is already completed.");
  }
  if (delivery.status === "issue_reported") {
    throw new ApiError(409, "An issue is open on this delivery. We will resolve it first.");
  }
  if (!canRespond(delivery, order)) {
    throw new ApiError(400, "This delivery cannot be confirmed yet.");
  }

  return { delivery, member, order };
}

const orderLabel = (order) => order.reference || `#${order.id}`;

export async function confirmReceipt(deliveryId, userId) {
  const { member, order } = await sequelize.transaction(async (transaction) => {
    const found = await lockOwnDelivery(deliveryId, userId, transaction);
    const now = new Date();

    await found.delivery.update(
      {
        status: "completed",
        completed_at: now,
        received_confirmed_at: now,
        received_confirmed_by: userId,
      },
      { transaction }
    );
    await completeOrder(found.delivery.order_id, transaction);

    return found;
  });

  await safeNotify(userId, {
    groupId: member.group_id,
    title: "Delivery completed",
    message: `You confirmed that you received order ${orderLabel(order)}. Thank you!`,
    key: `delivery-received:${deliveryId}`,
  });
  await safeNotifyAdmins({
    groupId: member.group_id,
    title: "Goods received",
    message: `${member.full_name} confirmed receipt of order ${orderLabel(order)}.`,
    key: `delivery-received-admin:${deliveryId}`,
  });

  return getMyDelivery(deliveryId, userId);
}

export async function reportIssue(deliveryId, description, userId) {
  const { member, order, number } = await sequelize.transaction(async (transaction) => {
    const found = await lockOwnDelivery(deliveryId, userId, transaction);
    const history = found.delivery.issue_history;

    await found.delivery.update(
      {
        status: "issue_reported",
        issue_history: [
          ...history,
          {
            description,
            reported_at: new Date().toISOString(),
            reported_by: userId,
            reported_by_name: found.member.full_name,
          },
        ],
      },
      { transaction }
    );

    return { ...found, number: history.length + 1 };
  });

  await safeNotifyAdmins({
    groupId: member.group_id,
    title: "Delivery issue reported",
    message: `${member.full_name} reported a problem with order ${orderLabel(order)}. Open Deliveries, Issue reported.`,
    key: `delivery-issue:${deliveryId}:${number}`,
  });
  await safeNotify(userId, {
    groupId: member.group_id,
    title: "We received your report",
    message: `We are looking into the problem with order ${orderLabel(order)}.`,
    key: `delivery-issue-received:${deliveryId}:${number}`,
  });

  return getMyDelivery(deliveryId, userId);
}
