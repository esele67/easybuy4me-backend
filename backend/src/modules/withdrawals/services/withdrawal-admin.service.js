import Decimal from "decimal.js";
import {
  sequelize,
  Contribution,
  GroupMember,
  Product,
  PurchasingGroup,
  User,
  WithdrawalRequest,
} from "../../../models/index.js";
import ApiError from "../../../utils/ApiError.js";
import { lagosToday } from "../../contributions/services/refund.service.js";
import { evaluateGroup } from "../../purchasing-groups/services/group-review.service.js";
import { notify } from "../../notifications/services/notification.service.js";
import { finances } from "./resolution.service.js";

const lock = (transaction) => ({ transaction, lock: transaction.LOCK.UPDATE });
const naira = (value) => `₦${Number(value).toLocaleString("en-NG")}`;

export async function detail(id) {
  const withdrawal = await WithdrawalRequest.findByPk(id);
  if (!withdrawal) throw new ApiError(404, "Withdrawal request not found.");
  const member = await GroupMember.findByPk(withdrawal.group_member_id);

  const [group, user, refunds] = await Promise.all([
    PurchasingGroup.findByPk(member.group_id, { include: [{ model: Product, as: "product" }] }),
    member.user_id ? User.findByPk(member.user_id) : null,
    Contribution.findAll({
      where: { group_member_id: member.id, type: "refund", status: ["pending", "confirmed"] },
      order: [["id", "ASC"]],
    }),
  ]);
  const { records, ...money } = await finances(member, withdrawal);
  const waiting = await Contribution.findAll({
    where: { group_member_id: member.id, type: "payment", status: "pending" },
    attributes: ["amount"],
  });
  money.pending_payments = waiting
    .reduce((sum, r) => sum.plus(r.amount), new Decimal(0))
    .toFixed(2);
  money.pending_payments_count = waiting.length;
  const penaltyKept = withdrawal.penalty_waived ? new Decimal(0) : new Decimal(withdrawal.penalty_amount || 0);

  return {
    id: withdrawal.id,
    status: withdrawal.status,
    after_full_payment: withdrawal.after_full_payment,
    suggested_penalty: withdrawal.after_full_payment ? group.penalty_amount : "0.00",
    penalty: withdrawal.penalty_waived ? "0.00" : withdrawal.penalty_amount,
    refund_amount: withdrawal.refund_amount,
    replacement_deadline: withdrawal.replacement_deadline,
    decision_note: withdrawal.decision_note,
    reason: withdrawal.reason,
    group: { name: group.name, status: group.status },
    member: {
      name: member.full_name,
      phone: member.phone,
      email: user?.email,
      profile_picture_url: user?.profile_picture_url || null,
    },
    account: user
      ? { bank_name: user.bank_name, account_name: user.account_name, account_number: user.account_number }
      : null,
    money,
    refunds: refunds.map((r) => ({
      id: r.id,
      amount: r.amount,
      status: r.status,
      method: r.method,
      reference: r.reference,
      payment_date: r.payment_date,
      // Only refunds that belong to this withdrawal carry its penalty breakdown.
      breakdown:
        Number(r.withdrawal_request_id) === Number(withdrawal.id)
          ? {
              original_eligible: new Decimal(r.amount).plus(penaltyKept).toFixed(2),
              penalty: penaltyKept.toFixed(2),
              final_payable: new Decimal(r.amount).toFixed(2),
            }
          : null,
    })),
    history: records.map((r) => ({
      id: r.id, type: r.type, amount: r.amount, status: r.status, date: r.payment_date,
    })),
  };
}

export async function approve(id, { penalty_amount, note }, admin) {
  const done = await sequelize.transaction(async (transaction) => {
    const withdrawal = await WithdrawalRequest.findByPk(id, lock(transaction));
    if (!withdrawal || withdrawal.status !== "requested") {
      throw new ApiError(409, "This request has already been reviewed.");
    }
    const member = await GroupMember.findByPk(withdrawal.group_member_id, lock(transaction));
    const group = await PurchasingGroup.findByPk(member.group_id, lock(transaction));
    if (member.status !== "active" || !["open", "completed"].includes(group.status)) {
      throw new ApiError(400, "This membership can no longer withdraw.");
    }

    const penalty = new Decimal(penalty_amount || 0);
    const suggested = new Decimal(withdrawal.after_full_payment ? group.penalty_amount : 0);
    if (penalty.gt(0) && !withdrawal.after_full_payment) {
      throw new ApiError(400, "No penalty applies before the whole group has paid.");
    }
    if (!penalty.eq(suggested) && !note) {
      throw new ApiError(400, "Say why the penalty differs from the group's rule.");
    }

    // Only confirmed money counts towards the refund. Payments still waiting for
    // verification are NOT rejected: the admin can verify them afterwards, and
    // the refund then grows to include them.
    const waitingPayments = await Contribution.count({
      where: { group_member_id: member.id, type: "payment", status: "pending" },
      transaction,
    });
    const net = new Decimal((await finances(member, withdrawal, transaction)).net_paid);
    if (penalty.gt(Decimal.max(net, 0))) {
      throw new ApiError(400, "The penalty cannot be more than the confirmed payments.");
    }
    const refund = Decimal.max(net.minus(penalty), 0);

    // One refund per withdrawal: reuse any that is already linked.
    const existingRefund = await Contribution.findOne({
      where: { withdrawal_request_id: withdrawal.id, type: "refund" },
      ...lock(transaction),
    });

    const refundCreated = refund.gt(0) && !existingRefund;
    if (refundCreated) {
      await Contribution.create(
        {
          group_member_id: member.id,
          type: "refund",
          reason: "withdrawal",
          amount: refund.toFixed(2),
          method: "bank_transfer", // replaced with the real method when paid
          payment_date: lagosToday(),
          status: "pending",
          submitted_by: admin.id,
          withdrawal_request_id: withdrawal.id,
        },
        { transaction }
      );
    }

    const deadline = new Date();
    deadline.setDate(deadline.getDate() + Number(group.replacement_period_days || 0));
    await member.update({ status: "withdrawing" }, { transaction });
    await withdrawal.update(
      {
        status: "awaiting_replacement",
        decided_by: admin.id,
        decided_at: new Date(),
        decision_note: note || null,
        replacement_deadline: deadline,
        penalty_amount: penalty.toFixed(2),
        penalty_waived: penalty.isZero(),
        refund_amount: refund.toFixed(2),
      },
      { transaction }
    );
    return { member, group, penalty, refund, refundCreated, waitingPayments };
  });

  await evaluateGroup(done.group.id);
  await notify([done.member.user_id], {
    groupId: done.group.id,
    title: "Withdrawal approved",
    message:
      `Your withdrawal was approved.${done.penalty.gt(0) ? ` A penalty of ${naira(done.penalty)} was deducted.` : ""}` +
      (done.refund.gt(0) ? ` Expect your refund of ${naira(done.refund)} soon.` : ""),
    key: `withdrawal-approved:${id}`,
  });

  // The route shows this to the admin, so a missing refund is never a mystery.
  return {
    refund_amount: done.refund.toFixed(2),
    refund_created: done.refundCreated,
    pending_payments: done.waitingPayments,
  };
}

export async function reject(id, note, admin) {
  const withdrawal = await sequelize.transaction(async (transaction) => {
    const found = await WithdrawalRequest.findByPk(id, lock(transaction));
    if (!found || found.status !== "requested") {
      throw new ApiError(409, "This request has already been reviewed.");
    }
    return found.update(
      { status: "rejected", decided_by: admin.id, decided_at: new Date(), decision_note: note || null },
      { transaction }
    );
  });

  const member = await GroupMember.findByPk(withdrawal.group_member_id);
  await evaluateGroup(member.group_id);
  await notify([member.user_id], {
    groupId: member.group_id,
    title: "Withdrawal rejected",
    message: `Your withdrawal request was rejected. ${note || ""}`,
    key: `withdrawal-rejected:${id}`,
  });
}
