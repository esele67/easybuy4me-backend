import { Op } from "sequelize";
import {
  sequelize,
  Contribution,
  GroupMember,
  Order,
  Product,
  PurchasingGroup,
  User,
  WithdrawalRequest,
} from "../../../models/index.js";
import { GroupReview } from "../../../models/groupReview.js";
import ApiError from "../../../utils/ApiError.js";
import { getNetPaid } from "../../group-members/services/payment-summary.js";
import { lagosToday } from "../../contributions/services/refund.service.js";
import { evaluateGroup } from "../../purchasing-groups/services/group-review.service.js";
import { notifyAdmins } from "../../notifications/services/notification.service.js";

const OPEN_REQUESTS = ["requested", "awaiting_replacement"];

// The penalty applies once the whole group has paid in full.
async function fullyPaid(group, transaction) {
  if (await GroupReview.findOne({ where: { group_id: group.id }, transaction })) return true;

  const members = await GroupMember.findAll({
    where: { group_id: group.id, status: ["active", "withdrawing"] },
    transaction,
  });
  const quantity = members.reduce((sum, m) => sum + Number(m.quantity), 0);
  if (quantity < Number(group.target_quantity)) return false;

  const paid = await getNetPaid(members.map((m) => m.id), transaction);
  return members.every((m) => paid.get(Number(m.id)).greaterThanOrEqualTo(m.amount_due));
}

// Returns why a membership cannot withdraw, or null when it can.
async function blocker(membership, group, transaction) {
  if (membership.status !== "active") return "Only active memberships can withdraw.";
  if (!["open", "completed"].includes(group.status)) return "This group no longer allows withdrawal.";
  if (!group.withdrawals_allowed) return "Withdrawals are not allowed for this group.";
  if (await Order.count({ where: { group_id: group.id }, transaction })) {
    return "Ordering has started. Contact an admin about leaving.";
  }
  const existing = await WithdrawalRequest.count({
    where: { group_member_id: membership.id, status: OPEN_REQUESTS },
    transaction,
  });
  return existing ? "You already have an open withdrawal request." : null;
}

export async function requestWithdrawal({ membership_id, reason }, user) {
  const { request, groupId } = await sequelize.transaction(async (transaction) => {
    const own = await GroupMember.findOne({
      where: { id: membership_id, user_id: user.id },
      transaction,
    });
    if (!own) throw new ApiError(404, "Your group membership was not found.");

    const group = await PurchasingGroup.findByPk(own.group_id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    const membership = await GroupMember.findByPk(own.id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    const problem = await blocker(membership, group, transaction);
    if (problem) throw new ApiError(400, problem);
    if (!reason || reason.trim().length < 5) throw new ApiError(400, "Give a reason for leaving.");

    const afterFull = await fullyPaid(group, transaction);
    const penalised = afterFull && Number(group.penalty_amount) > 0;
    const created = await WithdrawalRequest.create(
      {
        group_member_id: membership.id,
        reason: reason.trim(),
        status: "requested",
        requested_at: new Date(),
        after_cutoff: Boolean(
          group.withdrawal_cutoff_date && lagosToday() > group.withdrawal_cutoff_date
        ),
        penalty_amount: penalised ? group.penalty_amount : 0,
        penalty_waived: !penalised,
        after_full_payment: afterFull,
      },
      { transaction }
    );
    return { request: created, groupId: group.id };
  });

  // An unresolved request sends a reviewed group back to open.
  await evaluateGroup(groupId);
  await notifyAdmins({
    groupId,
    title: "Withdrawal requested",
    message: "A member asked to leave a purchasing group.",
    key: `withdrawal:${request.id}`,
  });
  return request;
}

export async function getOverview(userId) {
  const memberships = await GroupMember.findAll({
    where: { user_id: userId },
    include: [
      {
        model: PurchasingGroup,
        as: "group",
        include: [{ model: Product, as: "product", attributes: ["name", "image_url"] }],
      },
    ],
  });
  const ids = memberships.map((m) => m.id);
  const paid = await getNetPaid(ids);
  const requests = await WithdrawalRequest.findAll({
    where: { group_member_id: ids },
    order: [["requested_at", "DESC"]],
  });
  const refunds = await Contribution.findAll({
    where: { group_member_id: ids, type: "refund", status: ["pending", "confirmed"] },
  });
  const byId = new Map(memberships.map((m) => [Number(m.id), m]));

  const describe = (member) => ({
    membership_id: member.id,
    group_name: member.group.name,
    product_name: member.group.product?.name || member.group.name,
    image: member.group.product?.image_url || "",
    quantity: member.quantity,
    amount_due: member.amount_due,
    amount_paid: paid.get(Number(member.id)).toFixed(2),
  });

  const eligible = [];
  for (const member of memberships) {
    if (await blocker(member, member.group)) continue;
    eligible.push({
      ...describe(member),
      after_full_payment: await fullyPaid(member.group),
      penalty: (await fullyPaid(member.group)) ? member.group.penalty_amount : "0.00",
      cutoff_date: member.group.withdrawal_cutoff_date,
      replacement_days: member.group.replacement_period_days,
    });
  }

  const count = (status) => requests.filter((r) => r.status === status).length;

  return {
    eligible,
    requests: requests.map((r) => ({
      id: r.id,
      ...describe(byId.get(Number(r.group_member_id))),
      status: r.status,
      reason: r.reason,
      requested_at: r.requested_at,
      decision_note: r.decision_note,
      replacement_deadline: r.replacement_deadline,
      penalty: r.penalty_waived ? "0.00" : r.penalty_amount,
      refunds: refunds
        .filter((c) => Number(c.group_member_id) === Number(r.group_member_id))
        .map((c) => ({ id: c.id, amount: c.amount, status: c.status, reference: c.reference })),
    })),
    summary: {
      total: requests.length,
      awaiting_review: count("requested"),
      awaiting_replacement: count("awaiting_replacement"),
      completed: count("completed"),
      rejected: count("rejected"),
    },
  };
}

const BANK_FIELDS = ["bank_name", "account_name", "account_number"];

export async function getBank(userId) {
  const user = await User.findByPk(userId, { attributes: BANK_FIELDS });
  return Object.fromEntries(BANK_FIELDS.map((key) => [key, user?.[key] || ""]));
}

export async function saveBank(userId, data) {
  const [pendingRefunds, pendingWithdrawals] = await Promise.all([
    Contribution.count({
      where: {
        type: "refund",
        status: "pending",
      },
      include: [
        {
          model: GroupMember,
          as: "groupMember",
          attributes: [],
          where: { user_id: userId },
          required: true,
        },
      ],
    }),

    WithdrawalRequest.count({
      where: {
        status: {
          [Op.in]: OPEN_REQUESTS,
        },
      },
      include: [
        {
          model: GroupMember,
          as: "groupMember",
          attributes: [],
          where: { user_id: userId },
          required: true,
        },
      ],
    }),
  ]);

  if (pendingRefunds > 0 || pendingWithdrawals > 0) {
    throw new ApiError(
      409,
      "You cannot change your bank details while a refund or withdrawal is being processed."
    );
  }

  const [updated] = await User.update(data, {
    where: { id: userId },
  });

  if (!updated) {
    throw new ApiError(404, "User not found.");
  }
}