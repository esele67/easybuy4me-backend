import { Op } from "sequelize";
import Decimal from "decimal.js";

import {
  sequelize,
  GroupMember,
  PurchasingGroup,
  WithdrawalRequest,
  Contribution,
  CooperativeMember,
  Product,
  User,
} from "../../../models/index.js";
import { WithdrawalResolution } from "../../../models/withdrawalResolution.js";

import ApiError from "../../../utils/ApiError.js";
import { finances } from "./resolution.service.js";
import {
  assertCurrentVersion,
  currentTerms,
  recordAcceptance,
} from "../../group-leader/services/terms.service.js";

export async function requestWithdrawal(membershipId, reason, currentUser) {
  return sequelize.transaction(async (transaction) => {
    const membership = await GroupMember.findOne({
      where: {
        id: membershipId,
        user_id: currentUser.id,
      },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!membership) {
      throw new ApiError(404, "Your group membership was not found.");
    }

    if (membership.status !== "active") {
      throw new ApiError(
        400,
        "Only active memberships can request withdrawal."
      );
    }

    const group = await PurchasingGroup.findByPk(membership.group_id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!group) {
      throw new ApiError(404, "Purchasing group not found.");
    }

    if (group.status !== "open") {
      throw new ApiError(
        400,
        "Withdrawal requests are only available while the group is open."
      );
    }

    if (!group.withdrawals_allowed) {
      throw new ApiError(
        400,
        "Withdrawals are not allowed for this purchasing group."
      );
    }

    const existingRequest = await WithdrawalRequest.findOne({
      where: {
        group_member_id: membership.id,
        status: {
          [Op.in]: ["requested", "awaiting_replacement"],
        },
      },
      transaction,
    });

    if (existingRequest) {
      throw new ApiError(
        409,
        "You already have an active withdrawal request for this membership."
      );
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const cutoffDate = group.withdrawal_cutoff_date
      ? new Date(`${group.withdrawal_cutoff_date}T00:00:00`)
      : null;

    const afterCutoff =
      cutoffDate !== null && today > cutoffDate;

    const withdrawalRequest = await WithdrawalRequest.create(
      {
        group_member_id: membership.id,
        reason: reason || null,
        status: "requested",
        requested_at: new Date(),
        after_cutoff: afterCutoff,
        decided_by: null,
        decided_at: null,
        decision_note: null,
        replacement_deadline: null,
        replacement_member_id: null,
        penalty_amount: "0.00",
        platform_share: "0.00",
        group_share: "0.00",
        penalty_waived: true,
        refund_amount: "0.00",
        completed_at: null,
      },
      { transaction }
    );

    return withdrawalRequest;
  });
}

export async function getMyWithdrawalRequests(userId, query) {
  const { page, limit, status } = query;

  const memberships = await GroupMember.findAll({
    where: { user_id: userId },
    attributes: ["id"],
  });

  const membershipIds = memberships.map((membership) => membership.id);

  if (membershipIds.length === 0) {
    return {
      withdrawals: [],
      pagination: {
        page,
        limit,
        total: 0,
        totalPages: 0,
      },
    };
  }

  const where = {
    group_member_id: { [Op.in]: membershipIds },
  };

  if (status) {
    where.status = status;
  }

  const { count, rows } = await WithdrawalRequest.findAndCountAll({
    where,
    include: [
      {
        model: GroupMember,
        as: "groupMember",
        include: [
          {
            model: PurchasingGroup,
            as: "group",
            attributes: ["id", "name", "status"],
          },
        ],
      },
    ],
    order: [["requested_at", "DESC"]],
    limit,
    offset: (page - 1) * limit,
    distinct: true,
  });

  return {
    withdrawals: rows,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
}

export async function listWithdrawalRequests(query) {
  const { page, limit, status } = query;

  const where = {};

  if (status) {
    where.status = status;
  }

  const { count, rows } = await WithdrawalRequest.findAndCountAll({
    where,
    include: [
      {
        model: GroupMember,
        as: "groupMember",
        include: [
          {
            model: PurchasingGroup,
            as: "group",
            attributes: ["id", "name", "status"],
          },
          {
            model: User,
            as: "user",
            attributes: ["id", "full_name", "email", "phone", "profile_picture_url"],
          },
        ],
      },
      {
        model: User,
        as: "decidedBy",
        attributes: ["id", "full_name", "email", "profile_picture_url"],
      },
    ],
    order: [["requested_at", "ASC"]],
    limit,
    offset: (page - 1) * limit,
    distinct: true,
  });

  return {
    withdrawals: rows,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
}

export async function reviewWithdrawal(
  withdrawalId,
  decision,
  decisionNote,
  adminUser
) {
  return sequelize.transaction(async (transaction) => {
    const withdrawal = await WithdrawalRequest.findByPk(withdrawalId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!withdrawal) {
      throw new ApiError(404, "Withdrawal request not found.");
    }

    if (withdrawal.status !== "requested") {
      throw new ApiError(
        400,
        "This withdrawal request has already been reviewed."
      );
    }

    const membership = await GroupMember.findByPk(
      withdrawal.group_member_id,
      {
        transaction,
        lock: transaction.LOCK.UPDATE,
      }
    );

    if (!membership || membership.status !== "active") {
      throw new ApiError(
        400,
        "This membership is no longer eligible for withdrawal."
      );
    }

    const group = await PurchasingGroup.findByPk(membership.group_id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!group || group.status !== "open") {
      throw new ApiError(
        400,
        "This purchasing group is no longer open."
      );
    }

    if (decision === "reject") {
      await withdrawal.update(
        {
          status: "rejected",
          decided_by: adminUser.id,
          decided_at: new Date(),
          decision_note: decisionNote || null,
        },
        { transaction }
      );

      return withdrawal;
    }

    if (decision !== "approve") {
      throw new ApiError(400, "Invalid withdrawal decision.");
    }

    const replacementDeadline = new Date();
    replacementDeadline.setDate(
      replacementDeadline.getDate() +
        Number(group.replacement_period_days || 0)
    );

    await membership.update(
      {
        status: "withdrawing",
      },
      { transaction }
    );

    await withdrawal.update(
      {
        status: "awaiting_replacement",
        decided_by: adminUser.id,
        decided_at: new Date(),
        decision_note: decisionNote || null,
        replacement_deadline: replacementDeadline,
      },
      { transaction }
    );

    return withdrawal;
  });
}

// Statuses that mean the admin is settling the place, so it cannot be taken.
const BLOCKING_RESOLUTIONS = [
  "pending_admin_review",
  "info_requested",
  "refund_approved",
  "refund_completed",
  "reduction_approved",
];

/**
 * Open places a member can take over, found without knowing any withdrawal id.
 * The withdrawing member's identity is never returned. Each row says whether
 * THIS member may take it, and why not, using the same rules as
 * joinAsReplacement, which still re-checks everything when the member joins.
 */
export async function listReplacementVacancies(currentUser, { product_id, group_id } = {}) {
  const now = new Date();

  const requests = await WithdrawalRequest.findAll({
    where: {
      status: "awaiting_replacement",
      replacement_member_id: null,
      [Op.or]: [
        { replacement_deadline: null },
        { replacement_deadline: { [Op.gt]: now } },
      ],
    },
    include: [
      {
        model: GroupMember,
        as: "groupMember",
        required: true,
        where: { status: "withdrawing" },
        attributes: ["id", "group_id", "user_id", "quantity", "amount_due"],
        include: [
          {
            model: PurchasingGroup,
            as: "group",
            required: true,
            where: {
              status: "open",
              ...(group_id ? { id: group_id } : {}),
              ...(product_id ? { product_id } : {}),
            },
            include: [
              { model: Product, as: "product", attributes: ["id", "name", "image_url", "unit"] },
              { model: User, as: "leader", attributes: ["id", "full_name"] },
            ],
          },
        ],
      },
    ],
    order: [["replacement_deadline", "ASC"]],
  });

  // A place being settled by an admin is not available.
  const blocked = requests.length
    ? await WithdrawalResolution.findAll({
        where: {
          withdrawal_request_id: requests.map((r) => r.id),
          status: BLOCKING_RESOLUTIONS,
        },
        attributes: ["withdrawal_request_id"],
      })
    : [];
  const blockedIds = new Set(blocked.map((b) => Number(b.withdrawal_request_id)));

  const visible = requests.filter(
    (r) =>
      !blockedIds.has(Number(r.id)) &&
      Number(r.groupMember.user_id) !== Number(currentUser.id)
  );
  if (!visible.length) return [];

  const groupIds = [...new Set(visible.map((r) => Number(r.groupMember.group_id)))];
  const [mine, cooperativeRows] = await Promise.all([
    GroupMember.findAll({
      where: { user_id: currentUser.id, group_id: groupIds },
      attributes: ["group_id"],
    }),
    CooperativeMember.findAll({
      where: { user_id: currentUser.id, status: "active" },
      attributes: ["cooperative_id"],
    }),
  ]);
  const myGroups = new Set(mine.map((m) => Number(m.group_id)));
  const myCooperatives = new Set(cooperativeRows.map((c) => Number(c.cooperative_id)));

  return visible.map((request) => {
    const member = request.groupMember;
    const group = member.group;

    let reason = null;
    if (myGroups.has(Number(group.id))) {
      reason = "You already have a membership record in this group.";
    } else if (
      (group.join_policy === "cooperative_members" ||
        group.visibility === "cooperative_members") &&
      !(group.cooperative_id && myCooperatives.has(Number(group.cooperative_id)))
    ) {
      reason = "Only members of this group's cooperative can join it.";
    } else if (Number(member.quantity) > Number(group.max_units_per_member)) {
      reason = `This group now allows a maximum of ${group.max_units_per_member} unit(s) per member.`;
    }

    return {
      withdrawal_id: request.id,
      replacement_deadline: request.replacement_deadline,
      quantity: member.quantity,
      amount_due: member.amount_due,
      eligible: reason === null,
      reason,
      group: {
        id: group.id,
        name: group.name,
        bulk_price: group.bulk_price,
        leader_name: group.leader?.full_name || null,
      },
      product: group.product
        ? {
            id: group.product.id,
            name: group.product.name,
            image_url: group.product.image_url,
            unit: group.product.unit,
          }
        : null,
    };
  });
}

export async function joinAsReplacement(
  withdrawalId,
  currentUser,
  termsVersion
) {
  return sequelize.transaction(async (transaction) => {
    const withdrawal = await WithdrawalRequest.findByPk(
      withdrawalId,
      {
        transaction,
        lock: transaction.LOCK.UPDATE,
      }
    );

    if (!withdrawal) {
      throw new ApiError(404, "Withdrawal request not found.");
    }

    if (withdrawal.status !== "awaiting_replacement") {
      throw new ApiError(
        400,
        "This withdrawal is not currently awaiting a replacement."
      );
    }

    // Checked under the withdrawal lock, which a leader's report also takes,
    // so a place cannot be taken while the admin is settling it.
    const settling = await WithdrawalResolution.findOne({
      where: { withdrawal_request_id: withdrawal.id, status: BLOCKING_RESOLUTIONS },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (settling) {
      throw new ApiError(409, "This place is being settled and is not available.");
    }

    if (withdrawal.replacement_member_id) {
      throw new ApiError(
        409,
        "A replacement has already joined this withdrawal."
      );
    }

    if (
      withdrawal.replacement_deadline &&
      new Date() > new Date(withdrawal.replacement_deadline)
    ) {
      throw new ApiError(
        400,
        "The replacement period for this withdrawal has expired."
      );
    }

    const originalMembership = await GroupMember.findByPk(
      withdrawal.group_member_id,
      {
        transaction,
        lock: transaction.LOCK.UPDATE,
      }
    );

    if (!originalMembership || originalMembership.status !== "withdrawing") {
      throw new ApiError(
        400,
        "The original membership is no longer awaiting replacement."
      );
    }

    if (
      Number(originalMembership.user_id) === Number(currentUser.id)
    ) {
      throw new ApiError(
        400,
        "You cannot replace your own membership."
      );
    }

    const group = await PurchasingGroup.findByPk(
      originalMembership.group_id,
      {
        transaction,
        lock: transaction.LOCK.UPDATE,
      }
    );

    if (!group || group.status !== "open") {
      throw new ApiError(
        400,
        "This purchasing group is no longer open."
      );
    }

    // Same restrictions as a normal member: cooperative groups only take
    // active members of that cooperative.
    if (
      group.join_policy === "cooperative_members" ||
      group.visibility === "cooperative_members"
    ) {
      const cooperativeMember = group.cooperative_id
        ? await CooperativeMember.findOne({
            where: {
              cooperative_id: group.cooperative_id,
              user_id: currentUser.id,
              status: "active",
            },
            transaction,
          })
        : null;

      if (!cooperativeMember) {
        throw new ApiError(
          403,
          "Only members of this group's cooperative can join it."
        );
      }
    }

    // The replacement inherits the quantity, so it must still be allowed.
    if (
      Number(originalMembership.quantity) >
      Number(group.max_units_per_member)
    ) {
      throw new ApiError(
        400,
        `This group now allows a maximum of ${group.max_units_per_member} unit(s) per member.`
      );
    }

    const existingMembership = await GroupMember.findOne({
      where: {
        group_id: group.id,
        user_id: currentUser.id,
      },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (existingMembership) {
      throw new ApiError(
        409,
        "You already have a membership record in this group."
      );
    }

    // Payments still waiting for verification are left as they are. The admin
    // can verify them after the replacement, and the refund then includes them.

    // One set of financial rules for the whole flow: confirmed payments
    // minus confirmed refunds minus the penalty kept at approval.
    const money = await finances(originalMembership, withdrawal, transaction);
    const eligible = new Decimal(money.eligible_refund);

    const linkedRefunds = await Contribution.findAll({
      where: {
        withdrawal_request_id: withdrawal.id,
        type: "refund",
        status: ["pending", "confirmed"],
      },
      order: [["id", "ASC"]],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    const pendingRefund = linkedRefunds.find((r) => r.status === "pending");
    const paidRefunds = linkedRefunds.filter((r) => r.status === "confirmed");

    let refundAmount;
    let unrefundedBalance = new Decimal(0);

    if (pendingRefund) {
      refundAmount = eligible;
      if (eligible.gt(0)) {
        if (!new Decimal(pendingRefund.amount).eq(eligible)) {
          await pendingRefund.update(
            { amount: eligible.toFixed(2) },
            { transaction }
          );
        }
      } else {
        await pendingRefund.update(
          {
            status: "rejected",
            rejection_reason: "Nothing is left to refund after the penalty.",
          },
          { transaction }
        );
      }
    } else if (paidRefunds.length) {
      // A paid refund is a finished payment record and is never altered.
      refundAmount = paidRefunds.reduce(
        (sum, r) => sum.plus(r.amount),
        new Decimal(0)
      );
      // Anything above zero is shown to admins as an outstanding balance.
      unrefundedBalance = eligible;
    } else {
      refundAmount = eligible;
    }

    const now = new Date();

    await originalMembership.update(
      {
        status: "withdrawn",
        left_at: now,
      },
      { transaction }
    );

    const terms = await currentTerms(group, transaction);
    assertCurrentVersion(terms, termsVersion);
    await recordAcceptance(terms, currentUser.id, transaction);

    // The replacement takes over the original member's units.
    const replacementMembership = await GroupMember.create(
      {
        group_id: group.id,
        user_id: currentUser.id,
        full_name: currentUser.full_name,
        phone: currentUser.phone || null,
        quantity: originalMembership.quantity,
        amount_due: originalMembership.amount_due,
        status: "active",
        added_by: null,
        terms_accepted_at: now,
        joined_at: now,
        left_at: null,
      },
      { transaction }
    );

    // The vacancy is filled, never added to: reserved units must stay within the target.
    const reservedMembers = await GroupMember.findAll({
      where: {
        group_id: group.id,
        status: { [Op.in]: ["active", "withdrawing"] },
      },
      attributes: ["quantity"],
      transaction,
    });
    const reserved = reservedMembers.reduce(
      (total, member) => total + Number(member.quantity),
      0
    );
    if (reserved > Number(group.target_quantity)) {
      throw new ApiError(
        409,
        "This group has no free place for a replacement."
      );
    }

    await withdrawal.update(
      {
        status: "completed",
        replacement_member_id: replacementMembership.id,
        refund_amount: refundAmount.toFixed(2),
        completed_at: now,
      },
      { transaction }
    );

    return {
      withdrawal,
      replacementMembership,
      refundAmount: refundAmount.toFixed(2),
      unrefundedBalance: unrefundedBalance.toFixed(2),
    };
  });
}

export async function listOverdueWithdrawals(query) {
  const { page, limit } = query;
  const now = new Date();

  const { count, rows } = await WithdrawalRequest.findAndCountAll({
    where: {
      status: "awaiting_replacement",
      replacement_deadline: {
        [Op.lt]: now,
      },
    },
    include: [
      {
        model: GroupMember,
        as: "groupMember",
        include: [
          {
            model: PurchasingGroup,
            as: "group",
            attributes: ["id", "name", "status", "replacement_period_days"],
          },
          {
            model: User,
            as: "user",
            attributes: ["id", "full_name", "email", "phone", "profile_picture_url"],
          },
        ],
      },
      {
        model: User,
        as: "decidedBy",
        attributes: ["id", "full_name", "email", "profile_picture_url"],
      },
    ],
    order: [["replacement_deadline", "ASC"]],
    limit,
    offset: (page - 1) * limit,
    distinct: true,
  });

  return {
    withdrawals: rows,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
}

export async function extendReplacementDeadline(
  withdrawalId,
  extensionDays,
  extensionNote,
  adminUser
) {
  return sequelize.transaction(async (transaction) => {
    const withdrawal = await WithdrawalRequest.findByPk(withdrawalId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!withdrawal) {
      throw new ApiError(404, "Withdrawal request not found.");
    }

    if (withdrawal.status !== "awaiting_replacement") {
      throw new ApiError(
        400,
        "Only withdrawals awaiting replacement can be extended."
      );
    }

    if (!withdrawal.replacement_deadline) {
      throw new ApiError(
        400,
        "This withdrawal does not have a replacement deadline."
      );
    }

    if (new Date(withdrawal.replacement_deadline) >= new Date()) {
      throw new ApiError(
        400,
        "This replacement deadline has not expired yet."
      );
    }

    const membership = await GroupMember.findByPk(
      withdrawal.group_member_id,
      {
        transaction,
        lock: transaction.LOCK.UPDATE,
      }
    );

    if (!membership || membership.status !== "withdrawing") {
      throw new ApiError(
        400,
        "The original membership is not awaiting replacement."
      );
    }

    const group = await PurchasingGroup.findByPk(membership.group_id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!group || group.status !== "open") {
      throw new ApiError(
        400,
        "The purchasing group is no longer open."
      );
    }

    const newDeadline = new Date();
    newDeadline.setDate(newDeadline.getDate() + extensionDays);

    const extensionRecord =
      `Replacement period extended by ${extensionDays} day(s) by admin ${adminUser.id}.` +
      (extensionNote ? ` Reason: ${extensionNote}` : "");

    const previousNote = withdrawal.decision_note || "";

    await withdrawal.update(
      {
        replacement_deadline: newDeadline,
        decision_note: [previousNote, extensionRecord]
          .filter(Boolean)
          .join("\n"),
      },
      { transaction }
    );

    return withdrawal;
  });
}
