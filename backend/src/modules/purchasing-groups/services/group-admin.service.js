import Decimal from "decimal.js";
import {
  sequelize,
  Contribution,
  GroupMember,
  Order,
  Product,
  PurchasingGroup,
} from "../../../models/index.js";
import { AppSetting, ExtensionRequest } from "../../../models/phase3.js";
import ApiError from "../../../utils/ApiError.js";
import { getNetPaid } from "../../group-members/services/payment-summary.js";
import { lagosToday } from "../../contributions/services/refund.service.js";
import { evaluateGroup } from "./group-review.service.js";
import { notify, notifyAdmins } from "../../notifications/services/notification.service.js";

async function lockGroup(groupId, transaction) {
  const group = await PurchasingGroup.findByPk(groupId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  if (!group) throw new ApiError(404, "Purchasing group not found.");
  return group;
}

// Admins may edit everything except status, which follows the workflow.
export async function updateGroup(groupId, data, adminUser) {
  await sequelize.transaction(async (transaction) => {
    const group = await lockGroup(groupId, transaction);
    const changed = (key) =>
      data[key] !== undefined && Number(data[key]) !== Number(group[key]);
    const sensitive = ["product_id", "bulk_price", "regular_price", "target_quantity"].some(changed);

    const members = await GroupMember.findAll({
      where: { group_id: group.id, status: ["active", "withdrawing"] },
      transaction,
    });

    if (sensitive && (await Order.count({ where: { group_id: group.id }, transaction }))) {
      throw new ApiError(400, "Orders already exist, so price, quantity and product cannot change.");
    }
    if (sensitive && members.length && !data.confirm_override) {
      throw new ApiError(400, "Members have joined. Tick the override box to change these.");
    }

    const next = (key) => data[key] ?? group[key];
    if (new Decimal(next("bulk_price")).gte(next("regular_price"))) {
      throw new ApiError(400, "Bulk price must be lower than the regular price.");
    }
    const reserved = members.reduce((sum, m) => sum + Number(m.quantity), 0);
    if (Number(next("target_quantity")) < reserved) {
      throw new ApiError(400, `${reserved} units are already reserved.`);
    }
    if (data.product_id && !(await Product.findByPk(data.product_id, { transaction }))) {
      throw new ApiError(404, "Product not found.");
    }
    if (data.payment_deadline
        && data.payment_deadline !== group.payment_deadline
        && data.payment_deadline < lagosToday()) {
      throw new ApiError(400, "The payment deadline cannot be in the past.");
    }

    const priceChanged = changed("bulk_price");
    const { confirm_override, ...updates } = data;
    await group.update(updates, { transaction });

    if (!priceChanged) return;

    const netPaid = await getNetPaid(members.map((m) => m.id), transaction);
    for (const member of members) {
      const due = new Decimal(group.bulk_price).mul(member.quantity);
      await member.update({ amount_due: due.toFixed(2) }, { transaction });

      // Replace any earlier surplus refund that has not been paid yet.
      await Contribution.update(
        { status: "rejected", rejection_reason: "Replaced after a price change." },
        {
          where: { group_member_id: member.id, type: "refund", status: "pending", reason: "surplus" },
          transaction,
        }
      );
      const surplus = netPaid.get(Number(member.id)).minus(due);
      if (surplus.greaterThan(0)) {
        await Contribution.create(
          {
            group_member_id: member.id,
            type: "refund",
            reason: "surplus",
            amount: surplus.toFixed(2),
            method: "bank_transfer",
            payment_date: lagosToday(),
            status: "pending",
            submitted_by: adminUser.id,
          },
          { transaction }
        );
      }
    }
  });

  await evaluateGroup(groupId);
}

export async function requestExtension(groupId, data, user) {
  const group = await sequelize.transaction(async (transaction) => {
    const locked = await lockGroup(groupId, transaction);

    if (Number(locked.leader_id) !== Number(user.id)) {
      throw new ApiError(403, "Only the group leader can request an extension.");
    }
    if (locked.status !== "open" || !locked.payment_deadline) {
      throw new ApiError(400, "This group has no open payment deadline.");
    }
    if (data.requested_date <= locked.payment_deadline || data.requested_date < lagosToday()) {
      throw new ApiError(400, "Choose a date after the current deadline.");
    }
    const pending = await ExtensionRequest.findOne({
      where: { group_id: locked.id, status: "pending" },
      transaction,
    });
    if (pending) throw new ApiError(409, "A request is already waiting for a decision.");

    await ExtensionRequest.create(
      {
        group_id: locked.id,
        requested_by: user.id,
        current_deadline: locked.payment_deadline,
        requested_date: data.requested_date,
        reason: data.reason,
      },
      { transaction }
    );
    return locked;
  });

  await notifyAdmins({
    groupId: group.id,
    title: "Extension requested",
    message: `${group.name}: the leader asks to move the deadline to ${data.requested_date}.`,
    key: `extension-request:${group.id}:${Date.now()}`,
  });
}

export async function listPendingExtensions() {
  const requests = await ExtensionRequest.findAll({
    where: { status: "pending" },
    order: [["id", "ASC"]],
  });
  const groups = await PurchasingGroup.findAll({
    where: { id: requests.map((r) => r.group_id) },
    attributes: ["id", "name"],
  });
  return requests.map((r) => ({
    ...r.toJSON(),
    group_name: groups.find((g) => Number(g.id) === Number(r.group_id))?.name,
  }));
}

export async function decideExtension(requestId, { decision, note }, adminUser) {
  const { request, group } = await sequelize.transaction(async (transaction) => {
    const found = await ExtensionRequest.findByPk(requestId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!found || found.status !== "pending") {
      throw new ApiError(409, "This request is no longer pending.");
    }
    const locked = await lockGroup(found.group_id, transaction);

    if (decision === "approve") {
      if (locked.status !== "open" || found.requested_date < lagosToday()) {
        throw new ApiError(400, "This extension can no longer be applied.");
      }
      await locked.update({ payment_deadline: found.requested_date }, { transaction });
    }
    await found.update(
      {
        status: decision === "approve" ? "approved" : "rejected",
        decided_by: adminUser.id,
        decided_at: new Date(),
        decision_note: note || null,
      },
      { transaction }
    );
    return { request: found, group: locked };
  });

  await notify([request.requested_by], {
    groupId: group.id,
    title: `Extension ${request.status}`,
    message: `${group.name}: your extension to ${request.requested_date} was ${request.status}. ${request.decision_note || ""}`,
    key: `extension-decision:${request.id}`,
  });
}

export const getPickupLocation = async (transaction) =>
  (await AppSetting.findOne({ where: { name: "pickup_location" }, transaction }))?.value || "";

export async function setPickupLocation(value) {
  const [setting] = await AppSetting.findOrCreate({
    where: { name: "pickup_location" },
    defaults: { value },
  });
  await setting.update({ value });
}