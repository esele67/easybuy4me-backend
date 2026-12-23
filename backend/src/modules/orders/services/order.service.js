import { Op } from "sequelize";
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
import { GroupReview } from "../../../models/groupReview.js";
import ApiError from "../../../utils/ApiError.js";
import { getNetPaid } from "../../group-members/services/payment-summary.js";
import { getPickupLocation } from "../../purchasing-groups/services/group-admin.service.js";
import { notifyAdmins } from "../../notifications/services/notification.service.js";

const groupInclude = {
  model: PurchasingGroup,
  as: "group",
  include: [{ model: Product, as: "product" }],
};
const orderIncludes = [
  groupInclude,
  { model: User, as: "placedBy", attributes: ["id", "full_name", "email", "profile_picture_url"] },
];

export async function placeOrder(membershipId, data, user) {
  const order = await sequelize.transaction(async (transaction) => {
    const own = await GroupMember.findOne({
      where: { id: membershipId, user_id: user.id },
      transaction,
    });
    if (!own) throw new ApiError(404, "Your group membership was not found.");

    // Group first, then membership: the same order as the review services.
    const group = await PurchasingGroup.findByPk(own.group_id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    const membership = await GroupMember.findByPk(own.id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (membership.status !== "active") {
      throw new ApiError(400, "This membership cannot place an order.");
    }
    const review = await GroupReview.findOne({
      where: { group_id: group.id },
      order: [["id", "DESC"]],
      transaction,
    });
    if (group.status !== "completed" || review?.status !== "approved") {
      throw new ApiError(400, "This group has not been approved for ordering.");
    }
    const netPaid = await getNetPaid([membership.id], transaction);
    if (netPaid.get(Number(membership.id)).lessThan(membership.amount_due)) {
      throw new ApiError(400, "Complete your payment before ordering.");
    }
    if (await Order.findOne({ where: { active_membership_id: membership.id }, transaction })) {
      throw new ApiError(409, "You have already placed this order.");
    }

    const created = await Order.create(
      {
        group_id: group.id,
        group_member_id: membership.id,
        active_membership_id: membership.id,
        product_id: group.product_id,
        reference: `EB-${membership.id}-${Date.now().toString(36).toUpperCase()}`,
        quantity_ordered: membership.quantity,
        expected_total_cost: membership.amount_due,
        status: "placed",
        expected_delivery_date: group.expected_delivery_date,
        pickup_location: await getPickupLocation(transaction),
        placed_by: user.id,
      },
      { transaction }
    );

    const home = data.method === "delivery";

    // A fee paid on a temporarily cancelled order is not charged twice.
    const paidBefore = await Delivery.findOne({
      where: { group_member_id: membership.id, status: "cancelled", fee_status: "paid" },
      order: [["id", "DESC"]],
      transaction,
    });
    const carried = home && paidBefore;

    const newDelivery = await Delivery.create(
      {
        order_id: created.id,
        group_member_id: membership.id,
        quantity_expected: membership.quantity,
        method: data.method,
        method_chosen: true,
        delivery_address: home ? data.delivery_address : null,
        recipient_phone: home ? data.recipient_phone : membership.phone,
        delivery_fee: carried ? paidBefore.delivery_fee : "0.00",
        fee_status: carried ? "paid" : "none",
        fee_reference: carried ? paidBefore.fee_reference : null,
        fee_paid_at: carried ? paidBefore.fee_paid_at : null,
        status: "pending",
      },
      { transaction }
    );

    // The verified Paystack record follows the fee, so Admin can confirm it.
    if (carried) {
      await DeliveryFeePayment.update(
        { delivery_id: newDelivery.id },
        {
          where: { delivery_id: paidBefore.id, reference: paidBefore.fee_reference, status: "success" },
          transaction,
        }
      );
    }

    if (paidBefore) {
      // Pickup needs no fee, so the earlier one is owed back.
      if (!home) {
        await Order.update(
          { fee_refund_amount: paidBefore.delivery_fee },
          { where: { id: paidBefore.order_id }, transaction }
        );
      }
      await paidBefore.update(
        { fee_status: "none", notes: `Paid fee moved on from delivery ${paidBefore.id} to ${newDelivery.id}.` },
        { transaction }
      );
    }

    return created;
  });

  await notifyAdmins({
    groupId: order.group_id,
    title: "New order",
    message: `Order ${order.reference} was placed.`,
    key: `order:${order.id}`,
  });
  return order;
}

export async function listOrders(query) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const where = query.status ? { status: query.status } : {};

  const { rows, count } = await Order.findAndCountAll({
    where,
    distinct: true,
    include: [
      ...orderIncludes,
      {
        model: Delivery,
        as: "deliveries",
        include: [
          {
            model: GroupMember,
            as: "groupMember",
            attributes: ["id", "full_name", "phone", "user_id"],
            include: [{ model: User, as: "user", attributes: ["id", "profile_picture_url"] }],
          },
        ],
      },
    ],
    order: [["createdAt", "DESC"]],
    limit,
    offset: (page - 1) * limit,
  });

  return {
    orders: rows,
    pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) },
  };
}

export async function getMyOrders(userId, query) {
  const page = query.page || 1;
  const limit = query.limit || 20;

  const memberships = await GroupMember.findAll({
    where: { user_id: userId },
    attributes: ["id", "group_id", "quantity", "amount_due", "status"],
  });
  const ids = memberships.map((m) => m.id);

  const where = {
    [Op.or]: [
      { group_member_id: ids },
      // Old group orders are matched through the group.
      { group_member_id: null, group_id: memberships.map((m) => m.group_id) },
    ],
  };
  if (query.status) where.status = query.status;

  const { rows, count } = await Order.findAndCountAll({
    where,
    attributes: {
      exclude: ["supplier_contact", "actual_total_cost", "reconciliation_note", "notes", "placed_by", "fee_refund_reference"],
    },
    include: [groupInclude],
    order: [["createdAt", "DESC"]],
    limit,
    offset: (page - 1) * limit,
  });

  const deliveries = await Delivery.findAll({
    where: { order_id: rows.map((o) => o.id), group_member_id: ids },
    // Staff names and ids stay on the admin side.
    attributes: { exclude: ["issue_history", "fee_confirmed_by", "received_confirmed_by"] },
  });

  const orders = rows.map((row) => {
    const order = row.toJSON();
    order.group.members = memberships
      .filter((m) =>
        order.group_member_id
          ? Number(m.id) === Number(order.group_member_id)
          : Number(m.group_id) === Number(order.group_id)
      )
      .map((m) => ({
        id: m.id,
        quantity: m.quantity,
        amount_due: m.amount_due,
        status: m.status,
        deliveries: deliveries.filter(
          (d) => Number(d.order_id) === Number(order.id) && Number(d.group_member_id) === Number(m.id)
        ),
      }));
    return order;
  });

  return {
    orders,
    pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) },
  };
}

export async function getOrder(orderId) {
  const order = await Order.findByPk(orderId, { include: orderIncludes });
  if (!order) throw new ApiError(404, "Order not found.");
  return order;
}

export async function updateOrderStatus(orderId, data) {
  return sequelize.transaction(async (transaction) => {
    const order = await Order.findByPk(orderId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!order) throw new ApiError(404, "Order not found.");
    if (!order.group_member_id) {
      throw new ApiError(400, "Old group orders are read-only history.");
    }

    const allowed = {
      placed: ["processing", "cancelled"],
      processing: ["shipped", "cancelled"],
      shipped: ["received", "cancelled"],
      received: ["completed"],
    };
    if (!allowed[order.status]?.includes(data.status)) {
      throw new ApiError(400, `An order cannot move from ${order.status} to ${data.status}.`);
    }

    await order.update(
      { status: data.status, ...(data.status === "received" ? { received_at: new Date() } : {}) },
      { transaction }
    );

    return Order.findByPk(order.id, { include: orderIncludes, transaction });
  });
}
