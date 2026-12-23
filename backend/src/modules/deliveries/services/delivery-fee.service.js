// Delivery-fee payments. These are deliberately NOT contributions, so group
// totals, refunds, withdrawals and reconciliation never see them. Checkout and
// verification go through the same Paystack service as every other payment.
import { Op } from "sequelize";
import Decimal from "decimal.js";
import crypto from "node:crypto";

import {
  sequelize,
  Delivery,
  DeliveryFeePayment,
  GroupMember,
  Order,
  User,
} from "../../../models/index.js";
import { env } from "../../../config/env.js";
import ApiError from "../../../utils/ApiError.js";
import * as paystack from "../../contributions/services/paystack.service.js";

const CURRENCY = "NGN";
const ADMIN_ROLES = ["admin", "super_admin"];
const SUPPORT_PHONE = "+234 903 151 4346";
const PICKUP_PLACEHOLDER =
  "[Official EasyBuy4Me pickup address not yet configured]";

const toKobo = (amount) =>
  new Decimal(amount).times(100).toDecimalPlaces(0).toFixed(0);

const naira = (value) =>
  `₦${Number(value).toLocaleString("en-NG", { minimumFractionDigits: 2 })}`;

const newReference = () =>
  `EB4M-DF-${crypto.randomBytes(10).toString("hex").toUpperCase()}`;

/* ------------------------------------------------------------------ */
/* Instructions and notifications                                      */
/* ------------------------------------------------------------------ */

/** PICKUP_ADDRESS wins; otherwise the location already saved on the order. */
export function pickupAddress(order) {
  return (
    process.env.PICKUP_ADDRESS?.trim() ||
    order?.pickup_location?.trim() ||
    PICKUP_PLACEHOLDER
  );
}

/** What a member is told once Admin has confirmed their fee. */
export function confirmationMessage(method, order) {
  if (method === "pickup") {
    return (
      "Your payment has been confirmed! Your order is ready for collection. " +
      "You can visit the EasyBuy4Me pickup location on any weekday to collect your product. " +
      "Please ensure you bring the Paystack payment receipt sent to your email when coming. " +
      `Pickup address: ${pickupAddress(order)}`
    );
  }

  return (
    "Your delivery fee has been confirmed. EasyBuy4Me will contact you shortly to arrange your delivery. " +
    "Your order should arrive within 1–2 days. " +
    `If you have not heard from us within two days, please contact us on ${SUPPORT_PHONE}.`
  );
}

/**
 * A customer's order is finished once its delivery is. Runs inside the same
 * transaction, so the two can never disagree. Old group orders (no single
 * member) and cancelled orders are left alone.
 */
export async function completeOrder(orderId, transaction) {
  const order = await Order.findByPk(orderId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

  if (
    !order?.group_member_id ||
    ["completed", "cancelled"].includes(order.status)
  ) {
    return;
  }

  await order.update(
    { status: "completed", received_at: order.received_at || new Date() },
    { transaction }
  );
}

// A failed notification must never undo a payment or an admin action.
export async function safeNotify(userId, payload) {
  if (!userId) return;

  try {
    const { notify } = await import(
      "../../notifications/services/notification.service.js"
    );
    await notify([userId], payload);
  } catch (error) {
    console.error("Delivery notification failed:", error.message);
  }
}

export async function safeNotifyAdmins(payload) {
  try {
    const { notifyAdmins } = await import(
      "../../notifications/services/notification.service.js"
    );
    await notifyAdmins(payload);
  } catch (error) {
    console.error("Delivery fee admin alert failed:", error.message);
  }
}

async function contextFor(deliveryId) {
  const delivery = await Delivery.findByPk(deliveryId);
  const member =
    delivery && (await GroupMember.findByPk(delivery.group_member_id));
  const order = delivery && (await Order.findByPk(delivery.order_id));

  return { delivery, member, order };
}

export async function announceFeeSet(deliveryId) {
  const { delivery, member, order } = await contextFor(deliveryId);
  if (!member?.user_id) return;

  await safeNotify(member.user_id, {
    groupId: member.group_id,
    title: "Delivery fee required",
    message: `Your order ${order.reference || `#${order.id}`} is being processed. A delivery fee of ${naira(
      delivery.delivery_fee
    )} is required. Open My deliveries to pay it.`,
    key: `delivery-fee-set:${delivery.id}:${Date.now()}`,
  });
}

export async function announceFeeConfirmed(deliveryId) {
  const { delivery, member, order } = await contextFor(deliveryId);
  if (!member?.user_id) return;

  await safeNotify(member.user_id, {
    groupId: member.group_id,
    title:
      delivery.method === "pickup"
        ? "Your order is ready for collection"
        : "Your order is out for delivery",
    message: confirmationMessage(delivery.method, order),
    key: `delivery-fee-confirmed:${delivery.id}:${delivery.status}`,
  });
}

/* ------------------------------------------------------------------ */
/* Verification: the ONLY way a delivery fee becomes paid              */
/* ------------------------------------------------------------------ */

function findMismatch(attempt, delivery, order, tx) {
  if (tx.reference !== attempt.reference) {
    return "The transaction reference does not match.";
  }

  if (String(tx.currency || "").toUpperCase() !== CURRENCY) {
    return `Unexpected currency (${tx.currency}).`;
  }

  const paid = new Decimal(tx.amount ?? 0).toFixed(0);

  if (paid !== toKobo(attempt.amount)) {
    return "The amount received does not match this payment.";
  }

  const metadata =
    tx.metadata && typeof tx.metadata === "object" ? tx.metadata : {};

  if (
    Number(metadata.delivery_fee_payment_id) !== Number(attempt.id) ||
    Number(metadata.delivery_id) !== Number(delivery.id)
  ) {
    return "The transaction does not belong to this delivery.";
  }

  if (delivery.status === "cancelled" || order.status === "cancelled") {
    return "The order was cancelled.";
  }

  if (delivery.fee_status === "paid") {
    return "This delivery fee had already been paid.";
  }

  if (paid !== toKobo(delivery.delivery_fee)) {
    return "The delivery fee changed after this payment was started.";
  }

  return null;
}

async function applyGatewayResult(attemptId, deliveryId, tx) {
  return sequelize.transaction(async (transaction) => {
    const lock = transaction.LOCK.UPDATE;
    // Delivery first, everywhere, so two requests can never deadlock.
    const delivery = await Delivery.findByPk(deliveryId, { transaction, lock });
    const attempt = await DeliveryFeePayment.findByPk(attemptId, {
      transaction,
      lock,
    });

    // Repeated callbacks and webhook retries stop here.
    if (["success", "unapplied"].includes(attempt.status)) {
      return { status: attempt.status, changed: false };
    }

    const gateway = tx?.status;
    const fields = {
      gateway_response: tx?.gateway_response
        ? String(tx.gateway_response).slice(0, 255)
        : null,
    };
    let status = attempt.status;
    let problem = null;

    if (gateway === "success") {
      const order = await Order.findByPk(delivery.order_id, { transaction });
      const paidAt = tx.paid_at ? new Date(tx.paid_at) : new Date();

      problem = findMismatch(attempt, delivery, order, tx);
      status = problem ? "unapplied" : "success";

      Object.assign(fields, {
        problem,
        paid_at: paidAt,
        verified_at: new Date(),
        transaction_id: tx.id ? String(tx.id) : null,
        channel: tx.channel || null,
      });

      if (!problem) {
        await delivery.update(
          {
            fee_status: "paid",
            fee_reference: attempt.reference,
            fee_paid_at: paidAt,
          },
          { transaction }
        );
      }
    } else if (["failed", "reversed"].includes(gateway)) {
      if (status === "pending") status = "failed";
    } else if (
      status === "pending" &&
      attempt.expires_at &&
      new Date(attempt.expires_at) < new Date()
    ) {
      status = "abandoned";
    }

    const changed = status !== attempt.status;
    await attempt.update({ ...fields, status }, { transaction });

    return { status, problem, changed };
  });
}

/**
 * Asks Paystack about a delivery-fee reference and applies the answer. Used by
 * the webhook, the return from checkout and the expiry job. Safe to repeat.
 */
export async function processDeliveryFeeReference(reference) {
  const attempt = await DeliveryFeePayment.findOne({ where: { reference } });
  if (!attempt) return { found: false };

  if (["success", "unapplied"].includes(attempt.status)) {
    return { found: true, status: attempt.status };
  }

  // Never trust what the browser or webhook body says: ask Paystack.
  const tx = await paystack.verifyTransaction(reference);
  const outcome = await applyGatewayResult(attempt.id, attempt.delivery_id, tx);

  if (outcome.changed && outcome.status === "success") {
    const { member, order } = await contextFor(attempt.delivery_id);

    await safeNotify(attempt.user_id, {
      groupId: member.group_id,
      title: "Delivery fee received",
      message: `Your delivery fee of ${naira(attempt.amount)} was received. We will notify you once it has been confirmed.`,
      key: `delivery-fee-paid:${attempt.id}`,
    });
    await safeNotifyAdmins({
      groupId: member.group_id,
      title: "Delivery fee paid",
      message: `${member.full_name} paid ${naira(attempt.amount)} for order ${order.reference || `#${order.id}`}. Confirm it on the Deliveries page.`,
      key: `delivery-fee-to-confirm:${attempt.id}`,
    });
  }

  if (outcome.changed && outcome.status === "unapplied") {
    const { member } = await contextFor(attempt.delivery_id);

    await safeNotifyAdmins({
      groupId: member?.group_id,
      title: "Paystack payment needs attention",
      message: `A delivery-fee payment (${reference}) was received but not applied. ${outcome.problem} Review it in the Paystack dashboard.`,
      key: `delivery-fee-attention:${attempt.id}`,
    });
  }

  return { found: true, status: outcome.status };
}

async function tryProcess(reference) {
  try {
    await processDeliveryFeeReference(reference);
  } catch (error) {
    console.error("Delivery fee verification unavailable:", error.message);
  }
}

/* ------------------------------------------------------------------ */
/* Initiation and status                                               */
/* ------------------------------------------------------------------ */

function callbackUrl(role) {
  const base = role === "group_leader" ? "/group-leader" : "/member";

  try {
    return new URL(`${base}/deliveries`, env.PAYSTACK_CALLBACK_URL).toString();
  } catch {
    return env.PAYSTACK_CALLBACK_URL;
  }
}

const checkout = (attempt) => ({
  authorization_url: attempt.authorization_url,
  reference: attempt.reference,
});

export async function initiateDeliveryFeePayment(deliveryId, currentUser) {
  const user = await User.findByPk(currentUser.id, {
    attributes: ["id", "email"],
  });

  if (!user?.email) {
    throw new ApiError(
      400,
      "Your account needs an email address before you can pay online."
    );
  }

  // An earlier attempt may already have been paid: check before charging again.
  const earlier = await DeliveryFeePayment.findAll({
    where: { delivery_id: deliveryId, user_id: user.id, status: "pending" },
  });
  for (const row of earlier) await tryProcess(row.reference);

  const { attempt, order, reused } = await sequelize.transaction(
    async (transaction) => {
      const delivery = await Delivery.findByPk(deliveryId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      const member =
        delivery &&
        (await GroupMember.findByPk(delivery.group_member_id, { transaction }));

      if (!member || Number(member.user_id) !== Number(user.id)) {
        throw new ApiError(404, "Delivery record not found.");
      }

      const order = await Order.findByPk(delivery.order_id, { transaction });

      if (
        !order.group_member_id ||
        order.status === "cancelled" ||
        ["completed", "cancelled"].includes(delivery.status)
      ) {
        throw new ApiError(400, "This delivery can no longer be paid for.");
      }

      if (delivery.fee_status === "paid") {
        throw new ApiError(409, "This delivery fee has already been paid.");
      }

      if (
        delivery.fee_status !== "unpaid" ||
        Number(delivery.delivery_fee) <= 0
      ) {
        throw new ApiError(400, "No delivery fee has been set yet.");
      }

      const open = await DeliveryFeePayment.findOne({
        where: {
          delivery_id: delivery.id,
          status: "pending",
          amount: delivery.delivery_fee,
          expires_at: { [Op.gt]: new Date() },
        },
        transaction,
      });

      if (open) return { attempt: open, order, reused: true };

      const created = await DeliveryFeePayment.create(
        {
          delivery_id: delivery.id,
          user_id: user.id,
          amount: delivery.delivery_fee,
          reference: newReference(),
          status: "pending",
          expires_at: new Date(
            Date.now() + env.PAYSTACK_PENDING_MINUTES * 60 * 1000
          ),
        },
        { transaction }
      );

      return { attempt: created, order, reused: false };
    }
  );

  if (reused) {
    if (attempt.authorization_url) return checkout(attempt);
    throw new ApiError(
      409,
      "Your payment is still being set up. Please try again in a moment."
    );
  }

  try {
    const init = await paystack.initializeTransaction({
      email: user.email,
      amountKobo: Number(toKobo(attempt.amount)),
      reference: attempt.reference,
      callbackUrl: callbackUrl(currentUser.role),
      metadata: {
        delivery_fee_payment_id: attempt.id,
        delivery_id: attempt.delivery_id,
        user_id: user.id,
        custom_fields: [
          {
            display_name: "Delivery fee for",
            variable_name: "delivery_fee_order",
            value: order.reference || `Order #${order.id}`,
          },
        ],
      },
    });

    await attempt.update({ authorization_url: init.authorization_url });
    return checkout(attempt);
  } catch (error) {
    await DeliveryFeePayment.update(
      { status: "failed", problem: "Checkout could not be started." },
      { where: { id: attempt.id, status: "pending" } }
    );
    throw error;
  }
}

/** Called when the member returns from Paystack. */
export async function getDeliveryFeePaymentStatus(reference, user) {
  const where = { reference };
  if (!ADMIN_ROLES.includes(user.role)) where.user_id = user.id;

  if (!(await DeliveryFeePayment.findOne({ where }))) {
    throw new ApiError(404, "Payment not found.");
  }

  await tryProcess(reference);
  const attempt = await DeliveryFeePayment.findOne({ where });

  return {
    status: attempt.status,
    reference: attempt.reference,
    amount: attempt.amount,
    paid_at: attempt.paid_at,
    delivery_id: attempt.delivery_id,
  };
}

export async function expireStaleDeliveryFeePayments() {
  const stale = await DeliveryFeePayment.findAll({
    where: { status: "pending", expires_at: { [Op.lt]: new Date() } },
    order: [["expires_at", "ASC"]],
    limit: 50,
  });

  let expired = 0;

  for (const row of stale) {
    try {
      const result = await processDeliveryFeeReference(row.reference);
      if (result.status === "abandoned") expired += 1;
    } catch (error) {
      console.error("Expiry check failed:", row.reference, error.message);
    }
  }

  return expired;
}
