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

export async function submitContribution(
  membershipId,
  data,
  currentUser
) {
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
        "You can only submit payments for an active membership."
      );
    }

    const group = await PurchasingGroup.findByPk(
      membership.group_id,
      { transaction }
    );

    if (!group || group.status !== "open") {
      throw new ApiError(
        400,
        "Payments can only be submitted for an open group."
      );
    }

    if (data.idempotency_key) {
      const existing = await Contribution.findOne({
        where: {
          idempotency_key: data.idempotency_key,
        },
        transaction,
      });

      if (existing) {
        if (Number(existing.group_member_id) !== Number(membership.id)) {
          throw new ApiError(
            409,
            "This idempotency key has already been used."
          );
        }

        return existing;
      }
    }

    const amount = new Decimal(data.amount);

    if (!amount.isFinite() || amount.lessThanOrEqualTo(0)) {
      throw new ApiError(400, "Enter a valid payment amount.");
    }

    // Pending and confirmed payments both reserve the amount.
    const existingPayments = await Contribution.findAll({
      where: {
        group_member_id: membership.id,
        type: "payment",
        status: {
          [Op.in]: ["pending", "confirmed"],
        },
      },
      attributes: ["amount"],
      transaction,
    });

    const alreadySubmitted = existingPayments.reduce(
      (total, payment) => total.plus(payment.amount),
      new Decimal(0)
    );

    const outstanding = new Decimal(membership.amount_due)
      .minus(alreadySubmitted);

    if (amount.greaterThan(outstanding)) {
      throw new ApiError(
        400,
        `Your outstanding amount is ₦${Decimal.max(outstanding, 0).toFixed(2)}.`
      );
    }

    const reference = data.reference?.trim() || null;

    const referenceKey = reference
      ? `${data.method}:${reference.toLowerCase()}`
          .replace(/\s+/g, "")
          .slice(0, 100)
      : null;

    const contribution = await Contribution.create(
      {
        group_member_id: membership.id,
        type: "payment",
        reason: null,
        amount: amount.toFixed(2),
        method: data.method,
        reference,
        reference_key: referenceKey,
        idempotency_key: data.idempotency_key || null,
        payment_date: data.payment_date,
        notes: data.notes || null,
        status: "pending",
        submitted_by: currentUser.id,
        verified_by: null,
        verified_at: null,
        rejection_reason: null,
        withdrawal_request_id: null,
      },
      { transaction }
    );

    return contribution;
  });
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

export async function listPendingContributions(query) {
  const page = query.page || 1;
  const limit = query.limit || 20;

  const where = { status: "pending", type: "payment" };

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
      {
        model: User,
        as: "submitter",
        attributes: ["id", "full_name", "email"],
      },
    ],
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
      {
        model: User,
        as: "submitter",
        attributes: ["id", "full_name", "email"],
      },
    ],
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

export async function verifyContribution(contributionId, adminUser) {
  let groupId = null;
  let refundChange = null;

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

    if (contribution.status !== "pending") {
      throw new ApiError(
        400,
        "Only pending contributions can be verified."
      );
    }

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
        verified_by: adminUser.id,
        verified_at: new Date(),
        rejection_reason: null,
      },
      { transaction }
    );

    groupId = membership.group_id;

    // Keeps the member's refund in line with the money now confirmed.
    refundChange = await syncRefundAfterPayment(
      membership.id,
      adminUser.id,
      transaction
    );

    return contribution;
  });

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
  // on a replacement member. Re-check it once the payment is committed. A
  // failed check must not undo a payment that was already confirmed.
  if (groupId) {
    try {
      await evaluateGroup(groupId);
    } catch (error) {
      console.error("Group re-evaluation after payment failed:", error.message);
    }
  }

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
        ],
      },
      {
        model: User,
        as: "submitter",
        attributes: ["id", "full_name", "email"],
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