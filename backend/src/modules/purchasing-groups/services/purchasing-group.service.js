import { Op } from "sequelize";
import Decimal from "decimal.js";

import {
  sequelize,
  PurchasingGroup,
  Product,
  User,
  GroupMember,
  Contribution,
  WithdrawalRequest,
  Order,
} from "../../../models/index.js";

import ApiError from "../../../utils/ApiError.js";
import { checkRules } from "../../group-leader/services/calculations.js";
import { findGroupPrice, getRules } from "../../group-leader/services/rules.service.js";
import { notifyAdmins } from "../../notifications/services/notification.service.js";
import { currentTerms } from "../../group-leader/services/terms.service.js";

const adminRoles = ["admin", "super_admin"];

// Archived groups stay in the database but are left out of the normal lists.
const notArchived = () =>
  sequelize.literal("`PurchasingGroup`.`archived_at` IS NULL");

export async function createPurchasingGroup(data, currentUser) {
  if (!["member", "group_leader", ...adminRoles].includes(currentUser.role)) {
    throw new ApiError(403, "You are not permitted to create purchasing groups.");
  }

  const product = await Product.findByPk(data.product_id);

  if (!product || product.status !== "active") {
    throw new ApiError(404, "Active product not found.");
  }

  const isAdmin = adminRoles.includes(currentUser.role);
  const rules = await getRules();
  const regularPrice = new Decimal(product.regular_price);

  let bulkPrice = regularPrice; // placeholder until Admin approves a leader's request
  let replacementDays = Number(rules.min_replacement_days ?? 7);
  let penalty = new Decimal(0);

  if (isAdmin) {
    // An admin creates a group ready to use, so they set the price directly.
    const suggested = await findGroupPrice(product.id);
    const price = data.bulk_price ?? suggested;
    if (price === undefined || price === null) {
      throw new ApiError(400, "A group price is required.");
    }
    bulkPrice = new Decimal(price);
    if (bulkPrice.greaterThanOrEqualTo(regularPrice)) {
      throw new ApiError(400, "Bulk price must be lower than the regular product price.");
    }
    replacementDays = data.replacement_period_days;
    penalty = new Decimal(data.penalty_amount || 0);
  } else {
    // Price, replacement period and penalty are Admin's to set, whatever was sent.
    const problem = checkRules(
      { ...data, replacement_period_days: null, penalty_amount: 0 },
      rules
    );
    if (problem) throw new ApiError(400, problem);
  }

  const { group, leaderRequest } = await sequelize.transaction(async (transaction) => {
    const created = await PurchasingGroup.create({
      name: data.name,
      description: data.description || null,

      product_id: product.id,
      cooperative_id: null,
      leader_id: currentUser.id,

      status: "open",
      approval_status: isAdmin ? "approved" : "pending",

      regular_price: regularPrice.toFixed(2),
      bulk_price: bulkPrice.toFixed(2),

      target_quantity: data.target_quantity,
      max_units_per_member: data.max_units_per_member,

      visibility: "everyone",
      join_policy: "everyone",

      contribution_mode: data.contribution_mode,

      installment_amount: data.installment_amount || null,
      installment_frequency: data.installment_frequency || null,
      schedule_start_date: data.schedule_start_date || null,

      payment_deadline: data.payment_deadline || null,

      withdrawals_allowed: data.withdrawals_allowed,
      withdrawal_cutoff_date: data.withdrawal_cutoff_date || null,

      penalty_amount: penalty.toFixed(2),
      terms_text: data.terms_text || null,
      platform_penalty_percent: "0.00",

      replacement_period_days: replacementDays,

      expected_delivery_date: data.expected_delivery_date || null,
    }, { transaction });

    // The first terms version is saved when the group is approved, because
    // the price is part of the terms. Admin-created groups are ready now.
    if (isAdmin) {
      await created.reload({ transaction });
      await currentTerms(created, transaction);
    }
    return { group: created, leaderRequest: !isAdmin };
  });

  if (leaderRequest) {
    await notifyAdmins({
      groupId: group.id,
      title: "New group request",
      message: `${currentUser.full_name} asks to start "${group.name}" for ${product.name} (${group.target_quantity} units). Set a group price to approve it.`,
      key: `group-request:${group.id}`,
    });
  }

  return PurchasingGroup.findByPk(group.id, {
    include: [{ model: Product, as: "product" }],
  });
}

export async function listPurchasingGroups(query, currentUser) {
  const page = query.page || 1;
  const limit = query.limit || 20;

  const role = String(currentUser?.role || "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  const isAdmin = ["admin", "administrator", "super_admin"].includes(role);

  const where = {};

  if (!isAdmin) {
    // Public/non-admin users only see publicly visible groups,
    // defaulting to open ones.
    where.visibility = "everyone";
    where.status = query.status || "open";
    // A request waiting for Admin's price is not available to members yet.
    where.approval_status = "approved";
  } else {
    // Admins see every group unless they filter by status. Requests that are
    // still waiting for a decision have their own list (Group Requests).
    if (query.status) where.status = query.status;
    where.approval_status = query.approval_status || { [Op.ne]: "pending" };
  }

  if (query.product_id) {
    where.product_id = query.product_id;
  }

  if (query.search) {
    where[Op.or] = [
      { name: { [Op.like]: `%${query.search}%` } },
      { description: { [Op.like]: `%${query.search}%` } },
    ];
  }

  where[Op.and] = notArchived();

  const { rows, count } = await PurchasingGroup.findAndCountAll({
    where,
    include: [
      {
        model: Product,
        as: "product",
      },
      {
        model: User,
        as: "leader",
        attributes: ["id", "full_name"],
      },
    ],
    order: [["createdAt", "DESC"]],
    limit,
    offset: (page - 1) * limit,
  });

  return {
    groups: rows,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
}

export async function getPurchasingGroup(groupId) {
  const group = await PurchasingGroup.findOne({
    where: {
      id: groupId,
      visibility: "everyone",
      [Op.and]: notArchived(),
    },
    include: [
      {
        model: Product,
        as: "product",
      },
      {
        model: User,
        as: "leader",
        attributes: ["id", "full_name"],
      },
    ],
  });

  if (!group) {
    throw new ApiError(404, "Purchasing group not found.");
  }

  return group;
}

export async function cancelPurchasingGroup(
  groupId,
  reason,
  adminUser
) {
  return sequelize.transaction(async (transaction) => {
    const group = await PurchasingGroup.findByPk(groupId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!group) {
      throw new ApiError(404, "Purchasing group not found.");
    }

    if (group.status !== "open") {
      throw new ApiError(
        400,
        "Only open purchasing groups can be cancelled through this process."
      );
    }

    // An existing supplier order requires a separate cancellation
    // and supplier reconciliation process.
    const existingOrder = await Order.findOne({
      where: { group_id: group.id },
      transaction,
    });

    if (existingOrder) {
      throw new ApiError(
        400,
        "This group already has a supplier order. Use the order cancellation and reconciliation process."
      );
    }

    const members = await GroupMember.findAll({
      where: { group_id: group.id },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    const memberIds = members.map((member) => member.id);
    const now = new Date();

    const refundBalances = new Map();

    for (const member of members) {
      refundBalances.set(member.id, {
        payments: new Decimal(0),
        refunds: new Decimal(0),
      });
    }

    // Calculate balances from confirmed financial records only.
    if (memberIds.length > 0) {
      const financialRecords = await Contribution.findAll({
        where: {
          group_member_id: { [Op.in]: memberIds },
          status: "confirmed",
          type: { [Op.in]: ["payment", "refund"] },
        },
        attributes: ["group_member_id", "type", "amount"],
        transaction,
      });

      for (const record of financialRecords) {
        const balance = refundBalances.get(record.group_member_id);

        if (!balance) continue;

        if (record.type === "payment") {
          balance.payments = balance.payments.plus(record.amount);
        } else {
          balance.refunds = balance.refunds.plus(record.amount);
        }
      }

      // Reject pending payment submissions. They are not money received.
      await Contribution.update(
        {
          status: "rejected",
          rejection_reason:
            "The purchasing group was cancelled before payment verification.",
        },
        {
          where: {
            group_member_id: { [Op.in]: memberIds },
            type: "payment",
            status: "pending",
          },
          transaction,
        }
      );

      // Resolve outstanding withdrawal requests.
      const outstandingWithdrawals =
        await WithdrawalRequest.findAll({
          where: {
            group_member_id: { [Op.in]: memberIds },
            status: {
              [Op.in]: ["requested", "awaiting_replacement"],
            },
          },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });

      for (const withdrawal of outstandingWithdrawals) {
        const cancellationNote =
          `Withdrawal closed because purchasing group #${group.id} was cancelled.`;

        await withdrawal.update(
          {
            status: "cancelled",
            decided_by: adminUser.id,
            decided_at: now,
            decision_note: [
              withdrawal.decision_note,
              cancellationNote,
            ]
              .filter(Boolean)
              .join("\n")
              .slice(0, 500),
          },
          { transaction }
        );
      }

      // Close every membership that was still active or withdrawing.
      await GroupMember.update(
        {
          status: "withdrawn",
          left_at: now,
        },
        {
          where: {
            group_id: group.id,
            status: { [Op.in]: ["active", "withdrawing"] },
          },
          transaction,
        }
      );
    }

    await group.update(
      {
        status: "cancelled",
        cancellation_reason: reason,
        cancelled_by: adminUser.id,
        cancelled_at: now,
      },
      { transaction }
    );

    // Include every membership, including previously withdrawn
    // members, so their existing confirmed funds are not overlooked.
    const refundSummary = members.map((member) => {
      const balance = refundBalances.get(member.id);

      const refundableBalance = Decimal.max(
        balance.payments.minus(balance.refunds),
        0
      );

      return {
        group_member_id: member.id,
        user_id: member.user_id,
        full_name: member.full_name,
        phone: member.phone,
        previous_membership_status: member.status,
        confirmed_payments: balance.payments.toFixed(2),
        confirmed_refunds: balance.refunds.toFixed(2),
        refundable_balance: refundableBalance.toFixed(2),
      };
    });

    const totalRefundable = refundSummary.reduce(
      (total, member) =>
        total.plus(member.refundable_balance),
      new Decimal(0)
    );

    return {
      group,
      refundSummary,
      totalRefundable: totalRefundable.toFixed(2),
      refundStatus: "not_processed",
    };
  });
}