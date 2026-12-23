import { Op } from "sequelize";
import Decimal from "decimal.js";

import {
  sequelize,
  Contribution,
  GroupMember,
  PurchasingGroup,
  User,
} from "../../../models/index.js";

import ApiError from "../../../utils/ApiError.js";
import { syncRefundAfterPayment } from "./refund.service.js";
import { evaluateGroup } from "../../purchasing-groups/services/group-review.service.js";

/**
 * Confirms a pending payment that the caller has ALREADY locked, inside the
 * caller's transaction. Shared by the admin verification of historical manual
 * payments and by Paystack confirmation, so both follow identical rules:
 * membership checks, amount-due limit, refund synchronisation.
 */
export async function confirmLockedContribution(
  contribution,
  { fields = {}, refundActorId },
  transaction
) {
  const membership = await GroupMember.findByPk(
    contribution.group_member_id,
    {
      transaction,
      lock: transaction.LOCK.UPDATE,
    }
  );

  if (!membership) {
    throw new ApiError(404, "Group membership not found.");
  }

  if (contribution.type !== "payment") {
    throw new ApiError(
      400,
      "Only payment contributions can be verified here."
    );
  }

  // A member who is leaving can still have money in the group. Their
  // unverified payments must stay verifiable so the admin can account for
  // them and refund the right amount.
  if (!["active", "withdrawing", "withdrawn"].includes(membership.status)) {
    throw new ApiError(
      400,
      "Payments cannot be verified for an inactive membership."
    );
  }

  const confirmedPayments = await Contribution.findAll({
    where: {
      group_member_id: membership.id,
      type: "payment",
      status: "confirmed",
      id: { [Op.ne]: contribution.id },
    },
    attributes: ["amount"],
    transaction,
  });

  const confirmedTotal = confirmedPayments.reduce(
    (total, payment) => total.plus(payment.amount),
    new Decimal(0)
  );

  const newTotal = confirmedTotal.plus(contribution.amount);

  if (newTotal.greaterThan(membership.amount_due)) {
    throw new ApiError(
      400,
      "This payment would exceed the member's amount due."
    );
  }

  await contribution.update(
    {
      status: "confirmed",
      rejection_reason: null,
      ...fields,
    },
    { transaction }
  );

  // Keeps the member's refund in line with the money now confirmed.
  const refundChange = await syncRefundAfterPayment(
    membership.id,
    refundActorId,
    transaction
  );

  return {
    groupId: membership.group_id,
    userId: membership.user_id,
    refundChange,
  };
}

/**
 * Runs after a confirmation has been committed. A failure here must never
 * undo a payment that was already confirmed.
 */
export async function runPostConfirmationEffects({
  contributionId,
  groupId,
  refundChange,
}) {
  if (refundChange === "outstanding") {
    try {
      const { notifyAdmins } = await import(
        "../../notifications/services/notification.service.js"
      );
      await notifyAdmins({
        groupId,
        title: "Refund balance outstanding",
        message:
          "A payment from a member who already left was verified after their refund was paid. Open Withdrawals → Refunds to review the extra balance.",
        key: `outstanding-after-payment:${contributionId}`,
      });
    } catch (error) {
      console.error("Outstanding balance notice failed:", error.message);
    }
  }

  // A confirmed payment can complete a group, including one that was waiting
  // on a replacement member. Re-check it once the payment is committed.
  if (groupId) {
    try {
      await evaluateGroup(groupId);
    } catch (error) {
      console.error("Group re-evaluation after payment failed:", error.message);
    }
  }
}

export async function getMyContributions(userId, query) {
  const page = query.page || 1;
  const limit = query.limit || 20;

  const memberships = await GroupMember.findAll({
    where: { user_id: userId },
    attributes: ["id"],
  });

  const membershipIds = memberships.map((membership) => membership.id);

  if (membershipIds.length === 0) {
    return {
      contributions: [],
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

  if (query.status) {
    where.status = query.status;
  }

  const { rows, count } = await Contribution.findAndCountAll({
    where,
    include: [
      {
        model: GroupMember,
        as: "groupMember",
        include: [
          {
            model: PurchasingGroup,
            as: "group",
            attributes: ["id", "name", "bulk_price"],
          },
        ],
      },
    ],
    order: [["createdAt", "DESC"]],
    limit,
    offset: (page - 1) * limit,
  });

  return {
    contributions: rows,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
}

const adminListInclude = () => [
  {
    model: GroupMember,
    as: "groupMember",
    include: [
      {
        model: PurchasingGroup,
        as: "group",
        attributes: ["id", "name", "bulk_price"],
      },
      { model: User, as: "user", attributes: ["id", "profile_picture_url"] },
    ],
  },
  {
    model: User,
    as: "submitter",
    attributes: ["id", "full_name", "email", "profile_picture_url"],
  },
];

export async function listPendingContributions(query) {
  const page = query.page || 1;
  const limit = query.limit || 20;

  // Only historical manual payments appear in the admin verification queue.
  const where = {
    status: "pending",
    type: "payment",
    method: { [Op.ne]: "paystack" },
  };

  const { rows, count } = await Contribution.findAndCountAll({
    where,
    include: adminListInclude(),
    order: [["createdAt", "ASC"]],
    limit,
    offset: (page - 1) * limit,
  });

  return {
    contributions: rows,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
}

export async function listApprovedContributions(query) {
  const page = query.page || 1;
  const limit = query.limit || 20;

  const where = { status: "confirmed", type: "payment" };

  const { rows, count } = await Contribution.findAndCountAll({
    where,
    include: adminListInclude(),
    order: [["verified_at", "DESC"]],
    limit,
    offset: (page - 1) * limit,
  });

  return {
    contributions: rows,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
}

// Every Paystack payment, any status (pending, confirmed, failed, abandoned).
export async function listPaystackTransactions(query) {
  const page = query.page || 1;
  const limit = query.limit || 20;

  const where = { method: "paystack", type: "payment" };

  if (query.status) {
    where.status = query.status;
  }

  const { rows, count } = await Contribution.findAndCountAll({
    where,
    include: adminListInclude(),
    order: [["createdAt", "DESC"]],
    limit,
    offset: (page - 1) * limit,
  });

  return {
    contributions: rows,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
}

/**
 * Admin verification is kept only for HISTORICAL manual payments that were
 * still pending when Paystack was introduced. Paystack payments can never be
 * confirmed by an admin: only Paystack's own confirmation does that.
 */
export async function verifyContribution(contributionId, adminUser) {
  let applied = null;

  const confirmed = await sequelize.transaction(async (transaction) => {
    const contribution = await Contribution.findByPk(
      contributionId,
      {
        transaction,
        lock: transaction.LOCK.UPDATE,
      }
    );

    if (!contribution) {
      throw new ApiError(404, "Contribution not found.");
    }

    if (contribution.method === "paystack") {
      throw new ApiError(
        400,
        "Paystack payments are confirmed automatically once Paystack reports the money received. They cannot be verified manually."
      );
    }

    if (contribution.status !== "pending") {
      throw new ApiError(
        400,
        "Only pending contributions can be verified."
      );
    }

    applied = await confirmLockedContribution(
      contribution,
      {
        refundActorId: adminUser.id,
        fields: {
          verified_by: adminUser.id,
          verified_at: new Date(),
        },
      },
      transaction
    );

    return contribution;
  });

  await runPostConfirmationEffects({
    contributionId,
    groupId: applied.groupId,
    refundChange: applied.refundChange,
  });

  return confirmed;
}

export async function rejectContribution(
  contributionId,
  rejectionReason,
  adminUser
) {
  return sequelize.transaction(async (transaction) => {
    const contribution = await Contribution.findByPk(
      contributionId,
      {
        transaction,
        lock: transaction.LOCK.UPDATE,
      }
    );

    if (!contribution) {
      throw new ApiError(404, "Contribution not found.");
    }

    if (contribution.method === "paystack") {
      throw new ApiError(
        400,
        "Paystack payments cannot be rejected manually. Their status comes from Paystack."
      );
    }

    if (contribution.status !== "pending") {
      throw new ApiError(
        400,
        "Only pending contributions can be rejected."
      );
    }

    await contribution.update(
      {
        status: "rejected",
        verified_by: adminUser.id,
        verified_at: new Date(),
        rejection_reason: rejectionReason,
      },
      { transaction }
    );

    return contribution;
  });
}

export async function getGroupContributions(groupId, query) {
  const page = query.page || 1;
  const limit = query.limit || 20;

  const group = await PurchasingGroup.findByPk(groupId, {
    attributes: ["id", "name", "bulk_price"],
  });

  if (!group) {
    throw new ApiError(404, "Purchasing group not found.");
  }

  const memberships = await GroupMember.findAll({
    where: { group_id: groupId },
    attributes: ["id"],
  });

  const membershipIds = memberships.map((membership) => membership.id);

  if (membershipIds.length === 0) {
    return {
      group,
      contributions: [],
      pagination: {
        page,
        limit,
        total: 0,
        totalPages: 0,
      },
    };
  }

  const where = {
    group_member_id: {
      [Op.in]: membershipIds,
    },
  };

  if (query.status) {
    where.status = query.status;
  }

  const { rows, count } = await Contribution.findAndCountAll({
    where,
    include: [
      {
        model: GroupMember,
        as: "groupMember",
        attributes: [
          "id",
          "user_id",
          "full_name",
          "phone",
          "quantity",
          "amount_due",
          "status",
        ],
        include: [
          {
            model: PurchasingGroup,
            as: "group",
            attributes: ["id", "name", "bulk_price"],
          },
          { model: User, as: "user", attributes: ["id", "profile_picture_url"] },
        ],
      },
      {
        model: User,
        as: "submitter",
        attributes: ["id", "full_name", "email", "profile_picture_url"],
      },
    ],
    order: [["createdAt", "DESC"]],
    limit,
    offset: (page - 1) * limit,
    distinct: true,
  });

  return {
    group,
    contributions: rows,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
}
