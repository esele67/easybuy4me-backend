import Decimal from "decimal.js";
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
import { WithdrawalResolution as Resolution } from "../../../models/withdrawalResolution.js";
import ApiError from "../../../utils/ApiError.js";
import { evaluateGroup } from "../../purchasing-groups/services/group-review.service.js";
import { notify, notifyAdmins } from "../../notifications/services/notification.service.js";

const lock = (transaction) => ({ transaction, lock: transaction.LOCK.UPDATE });
const reference = (id) => `WR-${String(id).padStart(5, "0")}`;
const OPEN = ["pending_admin_review", "info_requested", "reduction_approved"];

export async function finances(member, withdrawal, transaction) {
  const records = await Contribution.findAll({
    where: { group_member_id: member.id },
    order: [["createdAt", "ASC"]],
    transaction,
  });
  const total = (type) =>
    records
      .filter((r) => r.type === type && r.status === "confirmed")
      .reduce((sum, r) => sum.plus(r.amount), new Decimal(0));
  const net = total("payment").minus(total("refund"));
  const penalty = withdrawal.penalty_waived
    ? new Decimal(0)
    : Decimal.min(withdrawal.penalty_amount, Decimal.max(net, 0));

  return {
    records,
    amount_due: member.amount_due,
    confirmed_payments: total("payment").toFixed(2),
    confirmed_refunds: total("refund").toFixed(2),
    net_paid: net.toFixed(2),
    outstanding: Decimal.max(new Decimal(member.amount_due).minus(net), 0).toFixed(2),
    penalty: penalty.toFixed(2),
    eligible_refund: Decimal.max(net.minus(penalty), 0).toFixed(2),
  };
}

async function view(resolution, withHistory = false) {
  const [group, member, withdrawal, submitter] = await Promise.all([
    PurchasingGroup.findByPk(resolution.group_id, { include: [{ model: Product, as: "product" }] }),
    GroupMember.findByPk(resolution.group_member_id),
    WithdrawalRequest.findByPk(resolution.withdrawal_request_id),
    User.findByPk(resolution.submitted_by),
  ]);
  const account = member.user_id
    ? await User.findByPk(member.user_id, { attributes: ["id", "profile_picture_url"] })
    : null;
  const { records, ...money } = await finances(member, withdrawal);
  const pendingRefunds = records.filter((r) => r.type === "refund" && r.status === "pending");

  return {
    ...resolution.toJSON(),
    reference: reference(resolution.id),
    submitted_by_name: submitter?.full_name,
    refund_pending: pendingRefunds.length > 0,
    group: {
      id: group.id,
      name: group.name,
      product: group.product?.name,
      regular_price: group.regular_price,
      group_price: group.bulk_price,
      current_value: new Decimal(group.bulk_price).mul(resolution.original_quantity).toFixed(2),
      new_value: new Decimal(group.bulk_price).mul(resolution.new_quantity).toFixed(2),
    },
    member: {
      name: member.full_name,
      phone: member.phone,
      profile_picture_url: account?.profile_picture_url || null,
      membership_id: member.id,
      status: member.status,
      terms_accepted_at: member.terms_accepted_at,
      reason: withdrawal.reason,
    },
    money,
    ...(withHistory
      ? {
          history: records.map((r) => ({
            id: r.id, type: r.type, amount: r.amount, status: r.status,
            date: r.payment_date, reference: r.reference,
          })),
          orders_in_group: await Order.count({ where: { group_id: group.id } }),
        }
      : {}),
  };
}

export async function listResolutions(status) {
  const rows = await Resolution.findAll({
    where: status ? { status } : {},
    order: [["id", "DESC"]],
    limit: 100,
  });
  return Promise.all(rows.map((row) => view(row)));
}

export async function getResolution(id) {
  const row = await Resolution.findByPk(id);
  if (!row) throw new ApiError(404, "Request not found.");
  return view(row, true);
}

async function ledGroup(groupId, user, options = {}) {
  const group = await PurchasingGroup.findByPk(groupId, options);
  if (!group || Number(group.leader_id) !== Number(user.id)) {
    throw new ApiError(403, "Only this group's leader can do this.");
  }
  return group;
}

export async function leaderOverview(groupId, user) {
  await ledGroup(groupId, user);
  const members = await GroupMember.findAll({ where: { group_id: groupId, status: "withdrawing" } });
  const rows = await Resolution.findAll({ where: { group_id: groupId }, order: [["id", "DESC"]] });
  const resolutions = await Promise.all(rows.map((row) => view(row)));
  const candidates = [];

  for (const member of members) {
    const withdrawal = await WithdrawalRequest.findOne({
      where: { group_member_id: member.id, status: "awaiting_replacement" },
    });
    const busy = resolutions.some(
      (r) => Number(r.group_member_id) === Number(member.id) && r.status !== "rejected"
    );
    if (!withdrawal || busy) continue;
    const { records, ...money } = await finances(member, withdrawal);
    candidates.push({
      withdrawal_request_id: withdrawal.id,
      membership_id: member.id,
      name: member.full_name,
      quantity: member.quantity,
      reason: withdrawal.reason,
      deadline: withdrawal.replacement_deadline,
      money,
    });
  }
  return { candidates, resolutions };
}

async function tell(row, title, text, includeMember = false) {
  const member = includeMember && (await GroupMember.findByPk(row.group_member_id));
  await notify([row.submitted_by, member?.user_id], {
    groupId: row.group_id,
    title,
    message: `${reference(row.id)} ${text}`,
    key: `resolution:${row.id}:${title}:${Date.now()}`,
  });
}

async function change(id, allowed, run) {
  return sequelize.transaction(async (transaction) => {
    const row = await Resolution.findByPk(id, lock(transaction));
    if (!row) throw new ApiError(404, "Request not found.");
    if (!allowed.includes(row.status)) {
      throw new ApiError(409, "This step is not available for the request's current status.");
    }
    await run(row, transaction);
    return row;
  });
}

export async function submit({ withdrawal_request_id, explanation }, user) {
  const row = await sequelize.transaction(async (transaction) => {
    const withdrawal = await WithdrawalRequest.findByPk(withdrawal_request_id, lock(transaction));
    const member =
      withdrawal && (await GroupMember.findByPk(withdrawal.group_member_id, lock(transaction)));
    if (!member) throw new ApiError(404, "Withdrawal request not found.");
    const group = await ledGroup(member.group_id, user, lock(transaction));

    if (withdrawal.status !== "awaiting_replacement" || member.status !== "withdrawing") {
      throw new ApiError(400, "This withdrawal is not waiting for a replacement.");
    }
    if (!["open", "completed"].includes(group.status)) {
      throw new ApiError(400, "This group can no longer be changed.");
    }
    if (await Resolution.findOne({ where: { withdrawal_request_id: withdrawal.id, status: OPEN }, transaction })) {
      throw new ApiError(409, "A request has already been submitted.");
    }

    return Resolution.create(
      {
        group_id: group.id,
        withdrawal_request_id: withdrawal.id,
        group_member_id: member.id,
        submitted_by: user.id,
        explanation,
        original_quantity: group.target_quantity,
        member_quantity: member.quantity,
        new_quantity: Math.max(Number(group.target_quantity) - Number(member.quantity), 0),
      },
      { transaction }
    );
  });

  await notifyAdmins({
    groupId: row.group_id,
    title: "Withdrawal resolution submitted",
    message: `${reference(row.id)} is waiting for review.`,
    key: `resolution:${row.id}:submitted`,
  });
  await tell(row, "Request received", "was received.");
}

export async function reply(id, message, user) {
  const row = await change(id, ["info_requested"], async (found, transaction) => {
    await ledGroup(found.group_id, user, { transaction });
    await found.update(
      { status: "pending_admin_review", explanation: `${found.explanation}\nReply: ${message}`.slice(0, 1000) },
      { transaction }
    );
  });
  await notifyAdmins({
    groupId: row.group_id,
    title: "Leader replied",
    message: `${reference(row.id)} has more information.`,
    key: `resolution:${row.id}:reply:${Date.now()}`,
  });
}

// The refund and penalty were settled when the withdrawal was approved.
export async function review(id, { action, note }, admin) {
  const row = await change(id, ["pending_admin_review", "info_requested"], async (found, transaction) => {
    const stamp = { reviewed_by: admin.id, reviewed_at: new Date(), decision_note: note || null };

    if (action === "approve") {
      const unpaid = await Contribution.count({
        where: { group_member_id: found.group_member_id, type: "refund", status: "pending" },
        transaction,
      });
      if (unpaid) throw new ApiError(400, "Pay the member's refund first.");
      await found.update({ ...stamp, status: "reduction_approved" }, { transaction });
      return;
    }
    if (!note) throw new ApiError(400, "Write an explanation.");
    await found.update(
      { ...stamp, status: action === "reject" ? "rejected" : "info_requested" },
      { transaction }
    );
  });
  await tell(row, "Resolution reviewed", `is now ${row.status.replaceAll("_", " ")}. ${note || ""}`);
}

export async function finalize(id, user) {
  const row = await change(id, ["reduction_approved"], async (found, transaction) => {
    const group = await ledGroup(found.group_id, user, lock(transaction));
    const member = await GroupMember.findByPk(found.group_member_id, lock(transaction));
    const withdrawal = await WithdrawalRequest.findByPk(found.withdrawal_request_id, lock(transaction));
    if (member.status !== "withdrawing") throw new ApiError(409, "This member is already settled.");

    if (await Order.count({ where: { active_membership_id: member.id }, transaction })) {
      throw new ApiError(400, "This member has an active order. An admin must cancel it first.");
    }
    const others = await GroupMember.findAll({
      where: { group_id: group.id, status: ["active", "withdrawing"] },
      transaction,
    });
    const reserved = others
      .filter((m) => Number(m.id) !== Number(member.id))
      .reduce((sum, m) => sum + Number(m.quantity), 0);
    const target = Number(group.target_quantity) - Number(member.quantity);
    if (target < 1 || reserved > target) {
      throw new ApiError(400, "The group cannot be reduced to this quantity.");
    }

    await group.update({ target_quantity: target }, { transaction });
    await member.update({ status: "withdrawn", left_at: new Date() }, { transaction });
    await withdrawal.update({ status: "completed", completed_at: new Date() }, { transaction });
    await found.update({ status: "completed", new_quantity: target, completed_at: new Date() }, { transaction });
  });

  await evaluateGroup(row.group_id);
  await tell(row, "Resolution completed", `is complete. The group now has ${row.new_quantity} units.`, true);
}
