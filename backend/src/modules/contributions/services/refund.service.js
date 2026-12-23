import Decimal from "decimal.js";
import crypto from "node:crypto";
import {
  sequelize,
  Contribution,
  GroupMember,
  PurchasingGroup,
  User,
  WithdrawalRequest,
} from "../../../models/index.js";
import ApiError from "../../../utils/ApiError.js";
import { getNetPaid } from "../../group-members/services/payment-summary.js";

export const lagosToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

const LIVE = ["pending", "confirmed"];

/**
 * Anyone who has left a group (withdrawn or removed) and still has money in it,
 * beyond a penalty the admin kept, gets one pending refund. Safe to repeat.
 * A withdrawal that already has a linked refund never gets a second one.
 */
export async function recordOwedRefunds(adminId) {
  const left = await GroupMember.findAll({
    where: { status: ["withdrawn", "removed"] },
    attributes: ["id"],
  });
  if (!left.length) return;

  const netPaid = await getNetPaid(left.map((m) => m.id));
  const penalised = await WithdrawalRequest.findAll({
    where: { group_member_id: left.map((m) => m.id), status: "completed", penalty_waived: false },
  });
  const kept = new Map(penalised.map((w) => [Number(w.group_member_id), w.penalty_amount]));

  for (const { id } of left) {
    if (!netPaid.get(Number(id)).greaterThan(kept.get(Number(id)) || 0)) continue;

    await sequelize.transaction(async (transaction) => {
      await GroupMember.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });

      const pending = await Contribution.findOne({
        where: { group_member_id: id, type: "refund", status: "pending" },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (pending) return;

      const withdrawal = await WithdrawalRequest.findOne({
        where: { group_member_id: id, status: "completed" },
        order: [["id", "DESC"]],
        transaction,
      });

      // The withdrawal already has its refund (pending or paid): never add another.
      // Extra money after a paid refund is handled by the admin "outstanding balance" action.
      if (withdrawal) {
        const linked = await Contribution.findOne({
          where: { withdrawal_request_id: withdrawal.id, type: "refund", status: LIVE },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (linked) return;
      }

      const owed = (await getNetPaid([id], transaction))
        .get(Number(id))
        .minus(kept.get(Number(id)) || 0);
      if (!owed.greaterThan(0)) return;

      await Contribution.create(
        {
          group_member_id: id,
          type: "refund",
          reason: withdrawal ? "withdrawal" : "other",
          amount: owed.toFixed(2),
          method: "bank_transfer", // replaced with the real method when paid
          payment_date: lagosToday(),
          status: "pending",
          submitted_by: adminId,
          withdrawal_request_id: withdrawal?.id || null,
        },
        { transaction }
      );
    });
  }
}

const refundInclude = () => [
  {
    model: GroupMember,
    as: "groupMember",
    attributes: ["id", "full_name", "phone", "status", "user_id"],
    include: [
      { model: PurchasingGroup, as: "group", attributes: ["id", "name"] },
      { model: User, as: "user", attributes: ["id", "profile_picture_url"] },
    ],
  },
  {
    model: WithdrawalRequest,
    as: "withdrawalRequest",
    required: false,
    attributes: ["id", "status", "penalty_amount", "penalty_waived", "refund_amount", "after_full_payment"],
  },
];

// Withdrawal refunds carry the penalty breakdown. An "additional balance"
// refund does not: its penalty was already taken from the first refund.
const isWithdrawalRefund = (refund) =>
  Boolean(refund.withdrawal_request_id) && refund.reason === "withdrawal";

// The backend is the only place the breakdown is worked out.
function breakdownOf(refund) {
  const withdrawal = refund.withdrawalRequest;
  if (!isWithdrawalRefund(refund) || !withdrawal) return null;
  const penalty = withdrawal.penalty_waived ? new Decimal(0) : new Decimal(withdrawal.penalty_amount || 0);
  const final = new Decimal(refund.amount);
  return {
    original_eligible: final.plus(penalty).toFixed(2),
    penalty: penalty.toFixed(2),
    final_payable: final.toFixed(2),
  };
}

function kindOf(refund) {
  if (isWithdrawalRefund(refund)) return "withdrawal";
  if (refund.withdrawal_request_id) return "balance";
  return refund.reason || "other";
}

// Payments a member has submitted that nobody has verified yet.
async function pendingPaymentTotals(memberIds) {
  const totals = new Map();
  if (!memberIds.length) return totals;

  const rows = await Contribution.findAll({
    where: { group_member_id: memberIds, type: "payment", status: "pending" },
    attributes: ["group_member_id", "amount"],
  });
  for (const row of rows) {
    const key = Number(row.group_member_id);
    const current = totals.get(key) || { count: 0, total: new Decimal(0) };
    totals.set(key, { count: current.count + 1, total: current.total.plus(row.amount) });
  }
  return totals;
}

async function present(refunds) {
  const pendingPayments = await pendingPaymentTotals(refunds.map((r) => r.group_member_id));
  const userIds = refunds.map((r) => r.groupMember?.user_id).filter(Boolean);
  const users = userIds.length
    ? await User.findAll({
        where: { id: userIds },
        attributes: ["id", "bank_name", "account_name", "account_number"],
      })
    : [];

  return refunds.map((refund) => {
    const user = users.find((u) => Number(u.id) === Number(refund.groupMember?.user_id));
    const account = user
      ? { bank_name: user.bank_name, account_name: user.account_name, account_number: user.account_number }
      : null;
    return {
      ...refund.toJSON(),
      kind: kindOf(refund),
      breakdown: breakdownOf(refund),
      account,
      pending_payments: (() => {
        const found = pendingPayments.get(Number(refund.group_member_id));
        return { count: found?.count || 0, total: (found?.total || new Decimal(0)).toFixed(2) };
      })(),
      bank_details_missing: !(account?.bank_name && account?.account_name && account?.account_number),
    };
  });
}

// One list for every refund: withdrawals, removals, cancellations and price changes.
export async function listPendingRefunds(adminUser, status = "pending") {
  const wanted = status === "all" ? LIVE : status === "confirmed" ? ["confirmed"] : ["pending"];
  if (wanted.includes("pending")) await recordOwedRefunds(adminUser.id);

  const refunds = await Contribution.findAll({
    where: { type: "refund", status: wanted },
    include: refundInclude(),
    order: [["createdAt", "DESC"]],
    limit: 200,
  });
  return present(refunds);
}

// Fresh copy of one refund, so the admin always sees the latest bank details.
export async function getRefund(refundId) {
  const refund = await Contribution.findByPk(refundId, { include: refundInclude() });
  if (!refund || refund.type !== "refund") throw new ApiError(404, "Refund not found.");
  return (await present([refund]))[0];
}

export async function confirmRefund(refundId, data, adminUser) {
  const paidOn = data.payment_date || lagosToday();
  if (paidOn > lagosToday()) throw new ApiError(400, "The payment date cannot be in the future.");

  const refund = await sequelize.transaction(async (transaction) => {
    const found = await Contribution.findByPk(refundId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!found || found.type !== "refund") throw new ApiError(404, "Refund not found.");
    if (found.status !== "pending") {
      throw new ApiError(409, "This refund has already been processed.");
    }

    // A withdrawing or withdrawn member's unverified payments change what they
    // are owed. Settle them first so the amount being paid is final.
    if (found.withdrawal_request_id) {
      const owner = await GroupMember.findByPk(found.group_member_id, { transaction });
      if (owner && ["withdrawing", "withdrawn"].includes(owner.status)) {
        const waiting = await Contribution.count({
          where: { group_member_id: owner.id, type: "payment", status: "pending" },
          transaction,
        });
        if (waiting > 0) {
          throw new ApiError(
            409,
            `This member still has ${waiting} payment(s) waiting for verification. Verify or reject them on the Contributions page first, then pay the refund.`
          );
        }
      }
    }

    // The amount is never taken from the request; it stays as stored.
    return found.update(
      {
        status: "confirmed",
        method: data.method,
        reference: data.reference || null,
        payment_date: paidOn,
        verified_by: adminUser.id,
        verified_at: new Date(),
      },
      { transaction }
    );
  });

  // Loaded here because the notification service also imports this file.
  const { notify } = await import("../../notifications/services/notification.service.js");
  const member = await GroupMember.findByPk(refund.group_member_id);
  await notify([member?.user_id], {
    groupId: member?.group_id,
    title: "Refund paid",
    message: `Your refund of ₦${Number(refund.amount).toLocaleString("en-NG")} has been paid.`,
    key: `refund-paid:${refund.id}`,
  });
  return refund;
}

/**
 * Asks the member to add ("missing") or fix ("correction") their bank details.
 * No bank information goes into the message.
 */
export async function requestBankDetails(refundId, type) {
  const refund = await Contribution.findByPk(refundId, {
    include: [{ model: GroupMember, as: "groupMember", attributes: ["id", "group_id", "user_id"] }],
  });
  if (!refund || refund.type !== "refund") throw new ApiError(404, "Refund not found.");
  if (refund.status !== "pending") throw new ApiError(409, "This refund has already been paid.");

  const member = refund.groupMember;
  const user = member?.user_id ? await User.findByPk(member.user_id) : null;
  if (!user) throw new ApiError(400, "This member has no account to notify.");

  const hasDetails = Boolean(user.bank_name && user.account_name && user.account_number);
  if (type === "missing" && hasDetails) {
    throw new ApiError(409, "The member has already added bank details. Use the correction request instead.");
  }
  if (type === "correction" && !hasDetails) {
    throw new ApiError(400, "The member has no bank details yet. Request them instead.");
  }

  // Changes when the member edits their details, so a fresh request is allowed afterwards.
  const fingerprint = crypto
    .createHash("sha256")
    .update(`${user.bank_name}|${user.account_name}|${user.account_number}`)
    .digest("hex")
    .slice(0, 12);

  const payload =
    type === "missing"
      ? {
          title: "Bank details needed",
          message:
            "Your withdrawal refund is awaiting payment. Please open Account, then Bank Details, and add your bank details so the administrator can process your refund.",
          key: `bank-missing:${refund.id}`,
        }
      : {
          title: "Bank details need correcting",
          message:
            "The bank details on your account need to be corrected before your refund can be processed. Please open Account, then Bank Details, review them, and update them.",
          key: `bank-correction:${refund.id}:${fingerprint}`,
        };

  const { notify } = await import("../../notifications/services/notification.service.js");
  const created = await notify([user.id], { groupId: member.group_id, ...payload });
  return { sent: created > 0 };
}

/**
 * Outstanding balances: a withdrawn member whose refund was already paid but who
 * still has more confirmed money on record than the penalty kept.
 * Owed = (confirmed payments - confirmed refunds) - penalty kept.
 */
async function outstandingFor(withdrawals, transaction) {
  if (!withdrawals.length) return [];

  const memberIds = withdrawals.map((w) => w.group_member_id);
  const members = await GroupMember.findAll({
    where: { id: memberIds },
    include: [{ model: PurchasingGroup, as: "group", attributes: ["id", "name"] }],
    transaction,
  });
  const netPaid = await getNetPaid(memberIds, transaction);
  const paidRefunds = await Contribution.findAll({
    where: { withdrawal_request_id: withdrawals.map((w) => w.id), type: "refund", status: "confirmed" },
    transaction,
  });
  const pendingRefunds = await Contribution.findAll({
    where: { group_member_id: memberIds, type: "refund", status: "pending" },
    attributes: ["group_member_id"],
    transaction,
  });

  const pendingFor = new Set(pendingRefunds.map((r) => Number(r.group_member_id)));
  const results = [];

  for (const withdrawal of withdrawals) {
    const member = members.find((m) => Number(m.id) === Number(withdrawal.group_member_id));
    if (!member || member.status !== "withdrawn") continue;
    if (pendingFor.has(Number(member.id))) continue;

    const paid = paidRefunds
      .filter((r) => Number(r.withdrawal_request_id) === Number(withdrawal.id))
      .reduce((sum, r) => sum.plus(r.amount), new Decimal(0));
    // Only members whose refund has already been paid; others use the normal queue.
    if (!paid.gt(0)) continue;

    const kept = withdrawal.penalty_waived ? new Decimal(0) : new Decimal(withdrawal.penalty_amount || 0);
    const owed = netPaid.get(Number(member.id)).minus(kept);
    if (!owed.gt(0)) continue;

    results.push({
      withdrawal_id: withdrawal.id,
      member_id: member.id,
      user_id: member.user_id,
      member_name: member.full_name,
      group_name: member.group?.name,
      original_eligible: paid.plus(kept).toFixed(2),
      penalty: kept.toFixed(2),
      already_paid: paid.toFixed(2),
      additional_owed: owed.toFixed(2),
      reason:
        "More confirmed money is on record for this member than the refund already paid plus the penalty kept (for example, a payment confirmed after the refund was paid).",
    });
  }
  return results;
}

export async function listOutstandingBalances() {
  const withdrawals = await WithdrawalRequest.findAll({
    where: { status: "completed" },
    order: [["id", "DESC"]],
    limit: 500,
  });
  const balances = await outstandingFor(withdrawals);

  const userIds = balances.map((b) => b.user_id).filter(Boolean);
  const users = userIds.length
    ? await User.findAll({
        where: { id: userIds },
        attributes: ["id", "bank_name", "account_name", "account_number"],
      })
    : [];

  return balances.map(({ user_id, ...balance }) => {
    const user = users.find((u) => Number(u.id) === Number(user_id));
    return {
      ...balance,
      account: user
        ? { bank_name: user.bank_name, account_name: user.account_name, account_number: user.account_number }
        : null,
    };
  });
}

// Creates ONE pending refund for the extra amount. The paid refund is never touched.
export async function createOutstandingRefund(withdrawalId, adminUser) {
  return sequelize.transaction(async (transaction) => {
    const withdrawal = await WithdrawalRequest.findByPk(withdrawalId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!withdrawal || withdrawal.status !== "completed") {
      throw new ApiError(404, "Completed withdrawal not found.");
    }
    await GroupMember.findByPk(withdrawal.group_member_id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    const [balance] = await outstandingFor([withdrawal], transaction);
    if (!balance) {
      throw new ApiError(409, "There is no outstanding balance for this withdrawal.");
    }

    return Contribution.create(
      {
        group_member_id: withdrawal.group_member_id,
        type: "refund",
        reason: "other",
        amount: balance.additional_owed,
        method: "bank_transfer", // replaced with the real method when paid
        payment_date: lagosToday(),
        notes: "Additional balance owed after the original withdrawal refund was paid.",
        status: "pending",
        submitted_by: adminUser.id,
        withdrawal_request_id: withdrawal.id,
      },
      { transaction }
    );
  });
}

/**
 * A withdrawing or withdrawn member's payment was just verified, so what they
 * are owed has changed. Brings the refund into line, inside the caller's
 * transaction:
 *  - a pending refund is updated (or rejected if nothing is left),
 *  - no refund yet: one is created,
 *  - a refund already paid is never touched; the extra shows up as an
 *    outstanding balance for the admin.
 * Returns "updated", "created", "outstanding" or null.
 */
export async function syncRefundAfterPayment(membershipId, adminId, transaction) {
  const member = await GroupMember.findByPk(membershipId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  if (!member || !["withdrawing", "withdrawn"].includes(member.status)) return null;

  const withdrawal = await WithdrawalRequest.findOne({
    where: { group_member_id: member.id, status: ["awaiting_replacement", "completed"] },
    order: [["id", "DESC"]],
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  if (!withdrawal) return null;

  const net = (await getNetPaid([member.id], transaction)).get(Number(member.id));
  const penalty = withdrawal.penalty_waived ? new Decimal(0) : new Decimal(withdrawal.penalty_amount || 0);
  const owed = Decimal.max(net.minus(penalty), 0);

  const linked = await Contribution.findAll({
    where: { withdrawal_request_id: withdrawal.id, type: "refund", status: LIVE },
    order: [["id", "ASC"]],
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  const pending = linked.find((r) => r.status === "pending");
  const paid = linked.some((r) => r.status === "confirmed");

  if (pending) {
    if (owed.gt(0)) {
      if (!new Decimal(pending.amount).eq(owed)) {
        await pending.update({ amount: owed.toFixed(2) }, { transaction });
      }
    } else {
      await pending.update(
        { status: "rejected", rejection_reason: "Nothing is left to refund after the penalty." },
        { transaction }
      );
    }
    await withdrawal.update({ refund_amount: owed.toFixed(2) }, { transaction });
    return "updated";
  }

  if (paid) return owed.gt(0) ? "outstanding" : null;

  if (owed.gt(0)) {
    await Contribution.create(
      {
        group_member_id: member.id,
        type: "refund",
        reason: "withdrawal",
        amount: owed.toFixed(2),
        method: "bank_transfer", // replaced with the real method when paid
        payment_date: lagosToday(),
        status: "pending",
        submitted_by: adminId,
        withdrawal_request_id: withdrawal.id,
      },
      { transaction }
    );
    await withdrawal.update({ refund_amount: owed.toFixed(2) }, { transaction });
    return "created";
  }

  return null;
}
