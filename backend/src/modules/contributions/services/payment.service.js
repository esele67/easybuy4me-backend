import { Op } from "sequelize";
import Decimal from "decimal.js";
import crypto from "node:crypto";

import {
  sequelize,
  Contribution,
  GroupMember,
  PurchasingGroup,
  Product,
  User,
} from "../../../models/index.js";

import { env } from "../../../config/env.js";
import ApiError from "../../../utils/ApiError.js";
import * as paystack from "./paystack.service.js";
import {
  confirmLockedContribution,
  runPostConfirmationEffects,
} from "./contribution.service.js";
import {
  expireStaleDeliveryFeePayments,
  processDeliveryFeeReference,
} from "../../deliveries/services/delivery-fee.service.js";

const CURRENCY = "NGN";
const ADMIN_ROLES = ["admin", "super_admin"];

const lagosDate = (value = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(value);

const toKobo = (amount) =>
  new Decimal(amount).times(100).toDecimalPlaces(0).toFixed(0);

const newReference = () =>
  `EB4M-${crypto.randomBytes(10).toString("hex").toUpperCase()}`;

const naira = (value) =>
  `₦${Number(value).toLocaleString("en-NG", { minimumFractionDigits: 2 })}`;

const presentationInclude = () => [
  {
    model: GroupMember,
    as: "groupMember",
    include: [
      {
        model: PurchasingGroup,
        as: "group",
        attributes: ["id", "name", "bulk_price"],
        include: [
          {
            model: Product,
            as: "product",
            attributes: ["id", "name", "image_url"],
          },
        ],
      },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Receipts                                                            */
/* ------------------------------------------------------------------ */

function makeReceiptNumber(contribution) {
  const year = lagosDate(contribution.paid_at || new Date()).slice(0, 4);
  return `RCT-${year}-${String(contribution.id).padStart(6, "0")}`;
}

/**
 * Creates the receipt for a payment Paystack has already confirmed. The number
 * comes from the contribution id, so it is the same every time. If this fails,
 * the confirmed payment is untouched and the receipt is retried on demand.
 */
export async function ensureReceipt(contributionId) {
  try {
    const contribution = await Contribution.findByPk(contributionId);

    if (
      !contribution ||
      contribution.method !== "paystack" ||
      contribution.status !== "confirmed"
    ) {
      return null;
    }

    if (contribution.receipt_number && contribution.receipt_generated_at) {
      return contribution;
    }

    await contribution.update({
      receipt_number: makeReceiptNumber(contribution),
      receipt_generated_at: new Date(),
      receipt_error: null,
    });

    return contribution;
  } catch (error) {
    console.error("Receipt generation failed:", error.message);

    try {
      await Contribution.update(
        { receipt_error: String(error.message).slice(0, 250) },
        { where: { id: contributionId } }
      );
    } catch (innerError) {
      console.error("Could not record receipt error:", innerError.message);
    }

    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

async function alertAdmins(contribution, message) {
  try {
    const membership = await GroupMember.findByPk(contribution.group_member_id, {
      attributes: ["group_id"],
    });
    const { notifyAdmins } = await import(
      "../../notifications/services/notification.service.js"
    );

    await notifyAdmins({
      groupId: membership?.group_id,
      title: "Paystack payment needs attention",
      message,
      key: `paystack-attention:${contribution.id}`,
    });
  } catch (error) {
    console.error("Admin alert failed:", error.message);
  }
}

async function pickRefundActor(memberUserId, transaction) {
  const admin = await User.findOne({
    where: { role: ADMIN_ROLES, status: "active" },
    attributes: ["id"],
    order: [["id", "ASC"]],
    transaction,
  });

  return admin?.id || memberUserId;
}

function findMismatch(contribution, tx) {
  if (tx.reference !== contribution.paystack_reference) {
    return "The transaction reference does not match.";
  }

  if (String(tx.currency || "").toUpperCase() !== CURRENCY) {
    return `Unexpected currency (${tx.currency}).`;
  }

  const paidKobo = new Decimal(tx.amount ?? 0).toFixed(0);

  if (paidKobo !== toKobo(contribution.amount)) {
    return `Amount mismatch: Paystack received ${naira(
      new Decimal(tx.amount ?? 0).div(100).toFixed(2)
    )}, expected ${naira(contribution.amount)}.`;
  }

  const metadata = tx.metadata && typeof tx.metadata === "object" ? tx.metadata : {};

  if (
    Number(metadata.contribution_id) !== Number(contribution.id) ||
    Number(metadata.membership_id) !== Number(contribution.group_member_id)
  ) {
    return "The transaction does not belong to this membership.";
  }

  return null;
}

/* ------------------------------------------------------------------ */
/* Verification: the ONLY way a Paystack payment becomes confirmed     */
/* ------------------------------------------------------------------ */

async function applyGatewayResult(contributionId, tx) {
  const outcome = { status: null, post: null, attention: null, amount: null };

  await sequelize.transaction(async (transaction) => {
    const contribution = await Contribution.findByPk(contributionId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    outcome.status = contribution.status;
    outcome.amount = contribution.amount;

    // Webhook retries and repeated callbacks end here: nothing runs twice.
    if (contribution.status === "confirmed") return;

    const gatewayStatus = tx?.status;
    const gatewayResponse = tx?.gateway_response
      ? String(tx.gateway_response).slice(0, 255)
      : null;

    const markUnapplied = async (problem) => {
      await contribution.update(
        {
          status: "failed",
          gateway_response: gatewayResponse,
          rejection_reason: `Paystack received this payment but it was not applied: ${problem}`.slice(
            0,
            300
          ),
          paystack_transaction_id: tx?.id ? String(tx.id) : null,
          paystack_channel: tx?.channel || null,
        },
        { transaction }
      );

      outcome.status = "failed";
      outcome.attention = problem;
    };

    if (gatewayStatus === "success") {
      const mismatch = findMismatch(contribution, tx);

      if (mismatch) {
        await markUnapplied(mismatch);
        return;
      }

      try {
        const refundActorId = await pickRefundActor(
          contribution.submitted_by,
          transaction
        );
        const paidAt = tx.paid_at ? new Date(tx.paid_at) : new Date();

        const applied = await confirmLockedContribution(
          contribution,
          {
            refundActorId,
            fields: {
              verified_by: null,
              verified_at: new Date(),
              payment_date: lagosDate(paidAt),
              paid_at: paidAt,
              paystack_transaction_id: tx.id ? String(tx.id) : null,
              paystack_channel: tx.channel || null,
              gateway_response: gatewayResponse,
            },
          },
          transaction
        );

        outcome.status = "confirmed";
        outcome.post = {
          contributionId: contribution.id,
          groupId: applied.groupId,
          userId: applied.userId,
          refundChange: applied.refundChange,
        };
      } catch (error) {
        // Validation errors are thrown before any write, so nothing is half done.
        if (!(error instanceof ApiError)) throw error;
        await markUnapplied(error.message);
      }

      return;
    }

    if (["failed", "reversed"].includes(gatewayStatus)) {
      if (contribution.status === "pending") {
        await contribution.update(
          { status: "failed", gateway_response: gatewayResponse },
          { transaction }
        );
        outcome.status = "failed";
      }
      return;
    }

    // Still waiting (or Paystack has no record): only expire it once its window has passed.
    if (
      contribution.status === "pending" &&
      contribution.expires_at &&
      new Date(contribution.expires_at) < new Date()
    ) {
      await contribution.update(
        {
          status: "abandoned",
          gateway_response: gatewayResponse,
          rejection_reason: "The payment was not completed in time.",
        },
        { transaction }
      );
      outcome.status = "abandoned";
    }
  });

  return outcome;
}

/**
 * Asks Paystack directly about a reference and applies the answer. Used by the
 * webhook, the return-from-checkout check and the expiry job. Safe to repeat.
 */
export async function processPaystackReference(reference) {
  const record = await Contribution.findOne({
    where: { paystack_reference: reference, method: "paystack" },
    attributes: ["id", "status"],
  });

  // Not a contribution: it may be a delivery-fee payment (same webhook).
  if (!record) return processDeliveryFeeReference(reference);

  if (record.status === "confirmed") {
    await ensureReceipt(record.id);
    return { found: true, status: "confirmed", contributionId: record.id };
  }

  // Never trust what the browser or webhook body says: ask Paystack.
  const tx = await paystack.verifyTransaction(reference);
  const outcome = await applyGatewayResult(record.id, tx);

  if (outcome.post) {
    await ensureReceipt(outcome.post.contributionId);

    await runPostConfirmationEffects(outcome.post);

    try {
      const { notify } = await import(
        "../../notifications/services/notification.service.js"
      );
      await notify([outcome.post.userId], {
        groupId: outcome.post.groupId,
        title: "Payment received",
        message: `Your payment of ${naira(outcome.amount)} was received. Your receipt is ready.`,
        key: `payment-confirmed:${outcome.post.contributionId}`,
      });
    } catch (error) {
      console.error("Payment notification failed:", error.message);
    }
  }

  if (outcome.attention) {
    await alertAdmins(
      { id: record.id, group_member_id: null, ...(await Contribution.findByPk(record.id)).get() },
      `A Paystack payment (${reference}) was received but could not be applied. ${outcome.attention} Review it in the Paystack dashboard.`
    );
  }

  return { found: true, status: outcome.status, contributionId: record.id };
}

/* ------------------------------------------------------------------ */
/* Initiation                                                          */
/* ------------------------------------------------------------------ */

export async function initiatePaystackPayment(membershipId, data, currentUser) {
  // Release any expired attempts first so they stop reserving the balance.
  await expireStalePaystackPayments({ membershipId });

  const user = await User.findByPk(currentUser.id, {
    attributes: ["id", "email", "full_name"],
  });

  if (!user?.email) {
    throw new ApiError(
      400,
      "Your account needs an email address before you can pay online."
    );
  }

  const { contribution, group, reused } = await sequelize.transaction(
    async (transaction) => {
      const membership = await GroupMember.findOne({
        where: { id: membershipId, user_id: currentUser.id },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!membership) {
        throw new ApiError(404, "Your group membership was not found.");
      }

      if (membership.status !== "active") {
        throw new ApiError(
          400,
          "You can only make payments for an active membership."
        );
      }

      const purchasingGroup = await PurchasingGroup.findByPk(
        membership.group_id,
        { transaction }
      );

      if (!purchasingGroup || purchasingGroup.status !== "open") {
        throw new ApiError(400, "Payments can only be made for an open group.");
      }

      if (data.idempotency_key) {
        const existing = await Contribution.findOne({
          where: { idempotency_key: data.idempotency_key },
          transaction,
        });

        if (existing) {
          if (
            Number(existing.group_member_id) !== Number(membership.id) ||
            existing.method !== "paystack"
          ) {
            throw new ApiError(409, "This idempotency key has already been used.");
          }

          return { contribution: existing, group: purchasingGroup, reused: true };
        }
      }

      const amount = new Decimal(data.amount);

      if (
        !amount.isFinite() ||
        amount.lessThanOrEqualTo(0) ||
        amount.decimalPlaces() > 2
      ) {
        throw new ApiError(400, "Enter a valid payment amount.");
      }

      // Same amount, still inside its window: send the member back to it.
      const resumable = await Contribution.findOne({
        where: {
          group_member_id: membership.id,
          type: "payment",
          method: "paystack",
          status: "pending",
          amount: amount.toFixed(2),
          expires_at: { [Op.gt]: new Date() },
        },
        transaction,
      });

      if (resumable) {
        return { contribution: resumable, group: purchasingGroup, reused: true };
      }

      // Pending and confirmed payments both reserve the amount.
      const existingPayments = await Contribution.findAll({
        where: {
          group_member_id: membership.id,
          type: "payment",
          status: { [Op.in]: ["pending", "confirmed"] },
        },
        attributes: ["amount"],
        transaction,
      });

      const alreadySubmitted = existingPayments.reduce(
        (total, payment) => total.plus(payment.amount),
        new Decimal(0)
      );

      const outstanding = new Decimal(membership.amount_due).minus(
        alreadySubmitted
      );

      if (amount.greaterThan(outstanding)) {
        throw new ApiError(
          400,
          `Your outstanding amount is ₦${Decimal.max(outstanding, 0).toFixed(2)}.`
        );
      }

      const reference = newReference();

      const created = await Contribution.create(
        {
          group_member_id: membership.id,
          type: "payment",
          reason: null,
          amount: amount.toFixed(2),
          method: "paystack",
          reference,
          reference_key: `paystack:${reference.toLowerCase()}`,
          paystack_reference: reference,
          idempotency_key: data.idempotency_key || null,
          payment_date: lagosDate(),
          notes: null,
          status: "pending",
          submitted_by: currentUser.id,
          verified_by: null,
          verified_at: null,
          rejection_reason: null,
          withdrawal_request_id: null,
          expires_at: new Date(
            Date.now() + env.PAYSTACK_PENDING_MINUTES * 60 * 1000
          ),
        },
        { transaction }
      );

      return { contribution: created, group: purchasingGroup, reused: false };
    }
  );

  if (reused) {
    if (contribution.status === "pending" && contribution.paystack_authorization_url) {
      return {
        contribution,
        authorization_url: contribution.paystack_authorization_url,
        reference: contribution.paystack_reference,
      };
    }

    if (contribution.status === "pending") {
      throw new ApiError(
        409,
        "Your payment is still being set up. Please try again in a moment."
      );
    }

    return {
      contribution,
      authorization_url: null,
      reference: contribution.paystack_reference,
    };
  }

  try {
    const init = await paystack.initializeTransaction({
      email: user.email,
      amountKobo: Number(toKobo(contribution.amount)),
      reference: contribution.paystack_reference,
      callbackUrl: env.PAYSTACK_CALLBACK_URL,
      metadata: {
        contribution_id: contribution.id,
        membership_id: contribution.group_member_id,
        group_id: group.id,
        user_id: currentUser.id,
        custom_fields: [
          {
            display_name: "Purchasing group",
            variable_name: "purchasing_group",
            value: group.name,
          },
        ],
      },
    });

    await contribution.update({
      paystack_authorization_url: String(init.authorization_url).slice(0, 255),
    });

    return {
      contribution,
      authorization_url: init.authorization_url,
      reference: contribution.paystack_reference,
    };
  } catch (error) {
    // Free the reserved balance straight away if checkout could not start.
    await Contribution.update(
      {
        status: "failed",
        rejection_reason: "Checkout could not be started.",
      },
      { where: { id: contribution.id, status: "pending" } }
    );

    throw error;
  }
}

/* ------------------------------------------------------------------ */
/* Expiry                                                              */
/* ------------------------------------------------------------------ */

/**
 * Checks each expired pending payment with Paystack first, so a payment that
 * was actually made is confirmed rather than abandoned.
 */
export async function expireStalePaystackPayments({ membershipId } = {}) {
  const where = {
    type: "payment",
    method: "paystack",
    status: "pending",
    expires_at: { [Op.lt]: new Date() },
  };

  if (membershipId) where.group_member_id = membershipId;

  const stale = await Contribution.findAll({
    where,
    attributes: ["id", "paystack_reference"],
    order: [["expires_at", "ASC"]],
    limit: 50,
  });

  // The scheduled (unfiltered) run also settles stale delivery-fee attempts.
  let expired = membershipId ? 0 : await expireStaleDeliveryFeePayments();

  for (const row of stale) {
    try {
      const result = await processPaystackReference(row.paystack_reference);
      if (result.status === "abandoned") expired += 1;
    } catch (error) {
      console.error("Expiry check failed:", row.paystack_reference, error.message);
    }
  }

  return expired;
}

/* ------------------------------------------------------------------ */
/* Reading and cancelling                                              */
/* ------------------------------------------------------------------ */

async function loadPayment(where, user, { ownerOnly = false } = {}) {
  const contribution = await Contribution.findOne({
    where,
    include: [
      {
        model: GroupMember,
        as: "groupMember",
        attributes: ["id", "user_id", "group_id"],
      },
    ],
  });

  const isOwner =
    Number(contribution?.groupMember?.user_id) === Number(user.id);
  const isAdmin = !ownerOnly && ADMIN_ROLES.includes(user.role);

  if (!contribution || contribution.method !== "paystack" || !(isOwner || isAdmin)) {
    throw new ApiError(404, "Payment not found.");
  }

  return contribution;
}

async function presentPayment(contributionId) {
  const contribution = await Contribution.findByPk(contributionId, {
    include: presentationInclude(),
  });

  return {
    status: contribution.status,
    receipt_ready: Boolean(
      contribution.receipt_number && contribution.receipt_generated_at
    ),
    contribution,
  };
}

const lastChecked = new Map();

/** Called when the member returns from checkout, and while the page waits. */
export async function getPaystackPaymentStatus(reference, user) {
  const payment = await loadPayment({ paystack_reference: reference }, user);

  if (payment.status === "confirmed") {
    await ensureReceipt(payment.id);
  } else {
    const last = lastChecked.get(reference) || 0;

    if (Date.now() - last > 3000) {
      if (lastChecked.size > 500) lastChecked.clear();
      lastChecked.set(reference, Date.now());

      try {
        await processPaystackReference(reference);
      } catch (error) {
        // Paystack unreachable: report what we know and let the page ask again.
        console.error("Paystack verification unavailable:", error.message);
      }
    }
  }

  return presentPayment(payment.id);
}

export async function cancelPaystackPayment(contributionId, user) {
  const payment = await loadPayment({ id: contributionId }, user, {
    ownerOnly: true,
  });

  if (payment.status !== "pending") {
    throw new ApiError(409, "Only a pending payment can be cancelled.");
  }

  // If the money has actually arrived, this confirms it instead of cancelling.
  const result = await processPaystackReference(payment.paystack_reference);

  if (result.status === "pending") {
    await sequelize.transaction(async (transaction) => {
      const locked = await Contribution.findByPk(payment.id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (locked.status === "pending") {
        await locked.update(
          {
            status: "abandoned",
            rejection_reason: "Cancelled by the member.",
          },
          { transaction }
        );
      }
    });
  }

  return presentPayment(payment.id);
}

export async function getReceipt(contributionId, user) {
  const payment = await loadPayment({ id: contributionId }, user);

  if (payment.status !== "confirmed") {
    throw new ApiError(
      409,
      "A receipt is only available after Paystack has confirmed the payment."
    );
  }

  if (!(await ensureReceipt(payment.id))) {
    throw new ApiError(
      500,
      "The receipt could not be generated right now. Please try again."
    );
  }

  const contribution = await Contribution.findByPk(payment.id, {
    include: presentationInclude(),
  });

  const membership = contribution.groupMember;
  const group = membership?.group;
  const owner = membership?.user_id
    ? await User.findByPk(membership.user_id, {
        attributes: ["id", "full_name", "email"],
      })
    : null;

  // Every value below comes from the verified transaction stored on the backend.
  return {
    brand: "EasyBuy4Me",
    receipt_number: contribution.receipt_number,
    issued_at: contribution.receipt_generated_at,
    member_name: membership?.full_name || owner?.full_name || null,
    member_email: owner?.email || null,
    group_name: group?.name || null,
    product_name: group?.product?.name || null,
    units: membership?.quantity ?? null,
    membership_reference: `GM-${contribution.group_member_id}`,
    contribution_reference: `CONT-${contribution.id}`,
    amount: new Decimal(contribution.amount).toFixed(2),
    currency: CURRENCY,
    paid_at: contribution.paid_at,
    payment_method: "Paystack",
    payment_channel: contribution.paystack_channel,
    paystack_reference: contribution.paystack_reference,
    status: "Successful",
  };
}
