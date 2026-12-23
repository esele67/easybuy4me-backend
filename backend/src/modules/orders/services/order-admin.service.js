import { sequelize, Delivery, GroupMember, Order, PurchasingGroup } from "../../../models/index.js";
import ApiError from "../../../utils/ApiError.js";
import { recordOwedRefunds } from "../../contributions/services/refund.service.js";
import { notify } from "../../notifications/services/notification.service.js";

async function lockOrder(orderId, transaction) {
  const order = await Order.findByPk(orderId, { transaction, lock: transaction.LOCK.UPDATE });
  if (!order) throw new ApiError(404, "Order not found.");
  if (!order.group_member_id) throw new ApiError(400, "Old group orders are read-only history.");
  return order;
}

// A cancelled order's delivery is closed, along with any complaint still open.
async function cancelDelivery(delivery, adminId, transaction) {
  const history = delivery.issue_history;
  const open = history.at(-1);
  const changes = { status: "cancelled" };

  if (open && !open.resolved_at) {
    changes.issue_history = [
      ...history.slice(0, -1),
      {
        ...open,
        outcome: "cancelled",
        resolution: "The order was cancelled.",
        resolved_at: new Date().toISOString(),
        resolved_by: adminId,
      },
    ];
  }

  await delivery.update(changes, { transaction });
}

export async function cancelOrder(orderId, { type, reason }, admin) {
  const { order, userId } = await sequelize.transaction(async (transaction) => {
    const found = await lockOrder(orderId, transaction);
    if (["completed", "cancelled"].includes(found.status)) {
      throw new ApiError(400, "This order can no longer be cancelled.");
    }
    const delivery = await Delivery.findOne({
      where: { order_id: found.id },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (delivery?.status === "completed") {
      throw new ApiError(400, "The goods have already been handed over.");
    }

    const permanent = type === "permanent";
    const feePaid = delivery?.fee_status === "paid" ? delivery.delivery_fee : 0;

    await found.update(
      {
        status: "cancelled",
        active_membership_id: null,
        cancellation_type: type,
        cancel_reason: reason,
        // A temporary cancellation keeps the paid fee for the next order.
        ...(permanent ? { fee_refund_amount: feePaid } : {}),
      },
      { transaction }
    );
    if (delivery) await cancelDelivery(delivery, admin.id, transaction);

    const member = await GroupMember.findByPk(found.group_member_id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (permanent) {
      await member.update({ status: "removed", left_at: new Date() }, { transaction });
    }
    return { order: found, userId: member.user_id };
  });

  // Creates the pending product refund; the refunds page also retries it.
  if (type === "permanent") await recordOwedRefunds(admin.id);

  await notify([userId], {
    groupId: order.group_id,
    title: "Order cancelled",
    message:
      type === "permanent"
        ? `Order ${order.reference} was cancelled permanently. ${reason} Your refund is being arranged.`
        : `Order ${order.reference} was cancelled. ${reason} You can place a new order; your payment is kept.`,
    key: `order-cancelled:${order.id}`,
  });
}

export async function reschedule(orderId, date) {
  const order = await sequelize.transaction(async (transaction) => {
    const found = await lockOrder(orderId, transaction);
    if (["completed", "cancelled"].includes(found.status)) {
      throw new ApiError(400, "This order can no longer be rescheduled.");
    }
    return found.update({ expected_delivery_date: date }, { transaction });
  });

  const member = await GroupMember.findByPk(order.group_member_id);
  const group = await PurchasingGroup.findByPk(order.group_id);
  await notify([member?.user_id], {
    groupId: group.id,
    title: "Delivery date changed",
    message: `Order ${order.reference} is now expected on ${date}.`,
    key: `reschedule:${order.id}:${date}`,
  });
}

export async function markFeeRefunded(orderId, reference) {
  return sequelize.transaction(async (transaction) => {
    const order = await lockOrder(orderId, transaction);
    if (!(Number(order.fee_refund_amount) > 0) || order.fee_refunded_at) {
      throw new ApiError(409, "There is no delivery fee refund waiting.");
    }
    await order.update(
      { fee_refund_reference: reference || null, fee_refunded_at: new Date() },
      { transaction }
    );
  });
}
