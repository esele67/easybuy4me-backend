import { Op } from "sequelize";
import Decimal from "decimal.js";

import {
  sequelize,
  GroupMember,
  PurchasingGroup,
  WithdrawalRequest,
  Contribution,
  User,
} from "../../../models/index.js";

import ApiError from "../../../utils/ApiError.js";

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
            attributes: ["id", "full_name", "email", "phone"],
          },
        ],
      },
      {
        model: User,
        as: "decidedBy",
        attributes: ["id", "full_name", "email"],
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

export async function joinAsReplacement(
  withdrawalId,
  currentUser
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

    // Calculate the original member's eligible refund.
    // Only confirmed payments count. Previously confirmed refunds
    // are deducted to prevent refunding the same money twice.
    const financialRecords = await Contribution.findAll({
      where: {
        group_member_id: originalMembership.id,
        status: "confirmed",
      },
      attributes: ["type", "amount"],
      transaction,
    });

    let confirmedPayments = new Decimal(0);
    let confirmedRefunds = new Decimal(0);

    for (const record of financialRecords) {
      if (record.type === "payment") {
        confirmedPayments = confirmedPayments.plus(record.amount);
      } else if (record.type === "refund") {
        confirmedRefunds = confirmedRefunds.plus(record.amount);
      }
    }

    const refundAmount = Decimal.max(
      confirmedPayments.minus(confirmedRefunds),
      0
    ).toFixed(2);

    const now = new Date();

    // Create the replacement membership using the original
    // member's reserved quantity and amount due.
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

    // The replacement now takes over the original member's units.
    await originalMembership.update(
      {
        status: "withdrawn",
        left_at: now,
      },
      { transaction }
    );

    // Prevent unverified payments from being verified after
    // the original membership has been withdrawn.
    await Contribution.update(
      {
        status: "rejected",
        rejection_reason:
          "Membership was withdrawn and replaced before payment verification.",
      },
      {
        where: {
          group_member_id: originalMembership.id,
          type: "payment",
          status: "pending",
        },
        transaction,
      }
    );

    await withdrawal.update(
      {
        status: "completed",
        replacement_member_id: replacementMembership.id,
        refund_amount: refundAmount,
        completed_at: now,
      },
      { transaction }
    );

    return {
      withdrawal,
      replacementMembership,
      refundAmount,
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
            attributes: ["id", "full_name", "email", "phone"],
          },
        ],
      },
      {
        model: User,
        as: "decidedBy",
        attributes: ["id", "full_name", "email"],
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