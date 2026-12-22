import Decimal from "decimal.js";
import { sequelize, GroupMember, Product, PurchasingGroup, User } from "../../../models/index.js";
import ApiError from "../../../utils/ApiError.js";
import { notify } from "../../notifications/services/notification.service.js";
import { findGroupPrice, getRules } from "./rules.service.js";
import { currentTerms } from "./terms.service.js";

const lagosToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

async function lockPending(groupId, transaction) {
  const group = await PurchasingGroup.findByPk(groupId, { transaction, lock: transaction.LOCK.UPDATE });
  if (!group) throw new ApiError(404, "Group request not found.");
  if (group.approval_status !== "pending") {
    throw new ApiError(409, "This request has already been decided.");
  }
  return group;
}

// Requests waiting for Admin, oldest first, with what Admin needs to decide.
export async function listRequests() {
  const [groups, rules] = await Promise.all([
    PurchasingGroup.findAll({
      where: { approval_status: "pending" },
      include: [
        { model: Product, as: "product", attributes: ["id", "name", "image_url", "unit", "regular_price"] },
        { model: User, as: "leader", attributes: ["id", "full_name"] },
      ],
      order: [["id", "ASC"]],
    }),
    getRules(),
  ]);

  return Promise.all(
    groups.map(async (group) => ({
      id: group.id,
      name: group.name,
      description: group.description,
      created_at: group.createdAt,
      leader_name: group.leader?.full_name || null,
      product: group.product,
      regular_price: group.product?.regular_price ?? group.regular_price,
      target_quantity: Number(group.target_quantity),
      max_units_per_member: Number(group.max_units_per_member),
      payment_deadline: group.payment_deadline,
      // Starting points for Admin's form. Admin can change every one of them.
      suggested_price: await findGroupPrice(group.product_id),
      default_replacement_days: Number(rules.min_replacement_days ?? 7),
    }))
  );
}

/**
 * Sets the group's own price (and the replacement period and penalty), opens
 * the group to members, and joins the leader as the first member.
 */
export async function approveRequest(groupId, input, admin) {
  const group = await sequelize.transaction(async (transaction) => {
    const locked = await lockPending(groupId, transaction);
    const product = await Product.findByPk(locked.product_id, { transaction });
    if (!product || product.status !== "active") throw new ApiError(400, "This product is no longer available.");

    const price = new Decimal(input.group_price);
    if (price.greaterThanOrEqualTo(product.regular_price)) {
      throw new ApiError(400, "The group price must be lower than the regular price.");
    }
    const deadline = input.payment_deadline || locked.payment_deadline;
    if (deadline && deadline < lagosToday()) {
      throw new ApiError(400, "The payment deadline has passed. Set a new one before approving.");
    }
    if (locked.schedule_start_date && deadline && locked.schedule_start_date > deadline) {
      throw new ApiError(400, "The payment deadline cannot be before the first instalment date.");
    }

    await locked.update(
      {
        regular_price: new Decimal(product.regular_price).toFixed(2),
        bulk_price: price.toFixed(2),
        replacement_period_days: input.replacement_period_days,
        penalty_amount: new Decimal(input.penalty_amount).toFixed(2),
        payment_deadline: deadline,
        approval_status: "approved",
        approval_note: input.note || null,
        approved_by: admin.id,
        approved_at: new Date(),
      },
      { transaction }
    );
    await locked.reload({ transaction });

    // The leader is one of the group's buyers and counts as one unit towards the target.
    const leader = await User.findByPk(locked.leader_id, { transaction });
    const already = await GroupMember.count({
      where: { group_id: locked.id, user_id: locked.leader_id },
      transaction,
    });
    if (leader && !already) {
      await GroupMember.create(
        {
          group_id: locked.id,
          user_id: leader.id,
          full_name: leader.full_name,
          phone: leader.phone || null,
          quantity: 1,
          amount_due: price.toFixed(2),
          status: "active",
          added_by: admin.id,
          // Not accepted yet: the leader reads the final terms and accepts them.
          terms_accepted_at: null,
          joined_at: new Date(),
        },
        { transaction }
      );
    }

    await currentTerms(locked, transaction);
    return locked;
  });

  await notify([group.leader_id], {
    groupId: group.id,
    title: "Your group was approved",
    message: `${group.name} is open for members at ${new Decimal(group.bulk_price).toFixed(2)} per unit. You are the first member, so please read the terms and make your own payment.`,
    key: `group-approved:${group.id}`,
  });
  return group;
}

export async function rejectRequest(groupId, note, admin) {
  const group = await sequelize.transaction(async (transaction) => {
    const locked = await lockPending(groupId, transaction);
    await locked.update(
      {
        approval_status: "rejected",
        approval_note: note,
        approved_by: admin.id,
        approved_at: new Date(),
        status: "cancelled",
        cancellation_reason: `Request declined: ${note}`.slice(0, 500),
        cancelled_by: admin.id,
        cancelled_at: new Date(),
      },
      { transaction }
    );
    return locked;
  });

  await notify([group.leader_id], {
    groupId: group.id,
    title: "Your group request was declined",
    message: `${group.name}: ${note}`,
    key: `group-declined:${group.id}`,
  });
  return group;
}
