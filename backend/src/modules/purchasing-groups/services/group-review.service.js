import {
  sequelize,
  GroupMember,
  Order,
  PurchasingGroup,
  WithdrawalRequest,
} from "../../../models/index.js";
import { GroupReview } from "../../../models/groupReview.js";
import ApiError from "../../../utils/ApiError.js";
import { getNetPaid } from "../../group-members/services/payment-summary.js";
import { getRules } from "../../group-leader/services/rules.service.js";

const latestReview = (groupId, transaction) =>
  GroupReview.findOne({ where: { group_id: groupId }, order: [["id", "DESC"]], transaction });

async function lockGroup(groupId, transaction) {
  const group = await PurchasingGroup.findByPk(groupId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  if (!group) throw new ApiError(404, "Purchasing group not found.");
  return group;
}

// Returns null when the group qualifies, otherwise the reason it does not.
async function findProblem(group, transaction) {
  const members = await GroupMember.findAll({
    where: { group_id: group.id, status: ["active", "withdrawing"] },
    transaction,
  });

  if (members.some((m) => m.status === "withdrawing")) {
    return "A member is still waiting for a replacement.";
  }

  const quantity = members.reduce((sum, m) => sum + Number(m.quantity), 0);
  if (quantity !== Number(group.target_quantity)) {
    return `The group has ${quantity} of ${group.target_quantity} required units.`;
  }

  const ids = members.map((m) => m.id);
  const openWithdrawals = await WithdrawalRequest.count({
    where: { group_member_id: ids, status: ["requested", "awaiting_replacement"] },
    transaction,
  });
  if (openWithdrawals > 0) return "A withdrawal request is still unresolved.";

  const netPaid = await getNetPaid(ids, transaction);
  const unpaid = members.filter((m) => netPaid.get(Number(m.id)).lessThan(m.amount_due));
  return unpaid.length ? `${unpaid.length} member(s) have not paid in full.` : null;
}

async function submitForReview(group, transaction) {
  await group.update({ status: "completed" }, { transaction });
  await GroupReview.create({ group_id: group.id, status: "pending" }, { transaction });
}

/**
 * Sends a qualifying open group for review, and reopens a reviewed group that
 * no longer qualifies. Safe to call repeatedly.
 */
export async function evaluateGroup(groupId) {
  return sequelize.transaction(async (transaction) => {
    const group = await lockGroup(groupId, transaction);
    const review = await latestReview(group.id, transaction);

    if (group.status === "open") {
      // A rejected group waits for someone to resubmit it.
      if (review?.status === "rejected") return false;
      if (await findProblem(group, transaction)) return false;
      await submitForReview(group, transaction);
      return true;
    }

    if (group.status === "completed" && ["pending", "approved"].includes(review?.status)) {
      // Once ordering has started, later refunds must not reopen the group.
      if (await Order.count({ where: { group_id: group.id }, transaction })) return false;

      const problem = await findProblem(group, transaction);
      if (!problem) return false;

      await GroupReview.create(
        { group_id: group.id, status: "rejected", reviewed_at: new Date(), note: problem },
        { transaction }
      );
      await group.update({ status: "open" }, { transaction });
      return true;
    }

    return false;
  });
}

export async function evaluateGroupForMembership(membershipId) {
  const membership = await GroupMember.findByPk(membershipId, { attributes: ["group_id"] });
  return membership ? evaluateGroup(membership.group_id) : false;
}

function assertCanReview(group, user) {
  const isAdmin = ["admin", "super_admin"].includes(user.role);
  if (!isAdmin && Number(group.leader_id) !== Number(user.id)) {
    throw new ApiError(403, "Only this group's leader or an admin can do this.");
  }
}

export async function reviewGroup(groupId, decision, note, user) {
  return sequelize.transaction(async (transaction) => {
    const group = await lockGroup(groupId, transaction);
    assertCanReview(group, user);

    const review = await latestReview(group.id, transaction);
    if (group.status !== "completed" || review?.status !== "pending") {
      throw new ApiError(409, "This group is not waiting for review.");
    }

    if (decision === "approve") {
      const isAdmin = ["admin", "super_admin"].includes(user.role);
      if (!isAdmin && !(await getRules(transaction)).leader_can_approve_group) {
        throw new ApiError(403, "Only an admin can approve this group.");
      }
      const problem = await findProblem(group, transaction);
      if (problem) throw new ApiError(400, `Cannot approve. ${problem}`);
    } else {
      // Reopen so payments, withdrawals and members can be corrected.
      await group.update({ status: "open" }, { transaction });
    }

    return review.update(
      {
        status: decision === "approve" ? "approved" : "rejected",
        reviewed_by: user.id,
        reviewed_at: new Date(),
        note: note || null,
      },
      { transaction }
    );
  });
}

export async function resubmitGroup(groupId, user) {
  return sequelize.transaction(async (transaction) => {
    const group = await lockGroup(groupId, transaction);
    assertCanReview(group, user);

    const review = await latestReview(group.id, transaction);
    if (group.status !== "open" || review?.status !== "rejected") {
      throw new ApiError(409, "Only a rejected group can be resubmitted.");
    }

    const problem = await findProblem(group, transaction);
    if (problem) throw new ApiError(400, `Cannot resubmit. ${problem}`);

    await submitForReview(group, transaction);
  });
}

export async function listPendingReviews() {
  const groups = await PurchasingGroup.findAll({
    where: { status: "completed" },
    attributes: ["id", "name", "target_quantity"],
    order: [["updatedAt", "ASC"]],
  });
  const reviews = await Promise.all(groups.map((g) => latestReview(g.id)));
  return groups.filter((_, index) => reviews[index]?.status === "pending");
}
