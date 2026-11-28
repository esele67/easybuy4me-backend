
import { Op } from "sequelize";
import Decimal from "decimal.js";

import {
  PurchasingGroup,
  Product,
  User,
} from "../../../models/index.js";

import ApiError from "../../../utils/ApiError.js";

const adminRoles = ["admin", "super_admin"];

export async function createPurchasingGroup(data, currentUser) {
  if (!["member", "group_leader", ...adminRoles].includes(currentUser.role)) {
    throw new ApiError(403, "You are not permitted to create purchasing groups.");
  }

  const product = await Product.findByPk(data.product_id);

  if (!product || product.status !== "active") {
    throw new ApiError(404, "Active product not found.");
  }

  const regularPrice = new Decimal(product.regular_price);
  const bulkPrice = new Decimal(data.bulk_price);

  if (bulkPrice.greaterThanOrEqualTo(regularPrice)) {
    throw new ApiError(
      400,
      "Bulk price must be lower than the regular product price."
    );
  }

  const group = await PurchasingGroup.create({
    name: data.name,
    description: data.description || null,

    product_id: product.id,
    cooperative_id: null,
    leader_id: currentUser.id,

    status: "open",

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

    penalty_amount: "0.00",
    platform_penalty_percent: "0.00",

    replacement_period_days: data.replacement_period_days,

    expected_delivery_date: data.expected_delivery_date || null,
  });

  return getPurchasingGroup(group.id);
}

export async function listPurchasingGroups(query) {
  const page = query.page || 1;
  const limit = query.limit || 20;

  const where = {
    visibility: "everyone",
  };

  if (query.status) {
    where.status = query.status;
  } else {
    where.status = "open";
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
