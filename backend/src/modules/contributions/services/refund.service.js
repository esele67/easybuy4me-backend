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

/**
 * Anyone who has left a group (withdrawn or removed) and still has money in it,
 * beyond a penalty the admin kept, gets one pending refund. Safe to repeat.
 */
export async function recordOwedRefunds(adminId) {
  const left = await GroupMember.findAll({
    where: { status: ["withdrawn", "removed"] },
    attributes: ["id"],
  });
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

      const owed = (await getNetPaid([id], transaction))
        .get(Number(id))
        .minus(kept.get(Number(id)) || 0);
      if (!owed.greaterThan(0)) return;

      const withdrawal = await WithdrawalRequest.findOne({
        where: { group_member_id: id, status: "completed" },
        transaction,
      });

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

// One list for every refund: withdrawals, removals, cancellations and price changes.
export async function listPendingRefunds(adminUser, status = "pending") {
  await recordOwedRefunds(adminUser.id);

  const refunds = await Contribution.findAll({
    where: {
      type: "refund",
      status: status === "all" ? ["pending", "confirmed"] : status === "confirmed" ? "confirmed" : "pending",
    },
    include: [
      {
        model: GroupMember,
        as: "groupMember",
        attributes: ["id", "full_name", "phone", "status", "user_id"],
        include: [{ model: PurchasingGroup, as: "group", attributes: ["id", "name"] }],
      },
    ],
    order: [["createdAt", "DESC"]],
    limit: 200,
  });

  const users = await User.findAll({
    where: { id: refunds.map((r) => r.groupMember?.user_id).filter(Boolean) },
    attributes: ["id", "bank_name", "account_name", "account_number"],
  });

  return refunds.map((refund) => {
    const user = users.find((u) => Number(u.id) === Number(refund.groupMember?.user_id));
    return {
      ...refund.toJSON(),
      account: user
        ? { bank_name: user.bank_name, account_name: user.account_name, account_number: user.account_number }
        : null,
    };
  });
}

export async function confirmRefund(refundId, data, adminUser) {
  const refund = await sequelize.transaction(async (transaction) => {
    const found = await Contribution.findByPk(refundId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!found || found.type !== "refund") throw new ApiError(404, "Refund not found.");
    if (found.status !== "pending") {
      throw new ApiError(409, "This refund has already been processed.");
    }

    return found.update(
      {
        status: "confirmed",
        method: data.method,
        reference: data.reference || null,
        payment_date: lagosToday(),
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