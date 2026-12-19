import {
  sequelize,
  Contribution,
  GroupMember,
  PurchasingGroup,
  WithdrawalRequest,
} from "../../../models/index.js";
import ApiError from "../../../utils/ApiError.js";
import { ExtensionRequest } from "../../../models/phase3.js";
import { getNetPaid } from "../../group-members/services/payment-summary.js";
import { lagosToday, recordOwedRefunds } from "../../contributions/services/refund.service.js";

async function lockOpenGroup(groupId, transaction) {
  const group = await PurchasingGroup.findByPk(groupId, {
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  if (!group) throw new ApiError(404, "Purchasing group not found.");
  if (group.status !== "open") throw new ApiError(400, "This group is not open.");
  return group;
}

export async function enforceDeadline(groupId, adminUser) {
  const result = await sequelize.transaction(async (transaction) => {
    const group = await lockOpenGroup(groupId, transaction);

    // The whole deadline day is allowed.
    if (!group.payment_deadline || group.payment_deadline >= lagosToday()) {
      throw new ApiError(400, "The payment deadline has not passed.");
    }

    const pendingRequest = await ExtensionRequest.findOne({
      where: { group_id: group.id, status: "pending" },
      transaction,
    });
    if (pendingRequest) throw new ApiError(400, "Decide the pending extension request first.");

    const members = await GroupMember.findAll({
      where: { group_id: group.id, status: "active" },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    const netPaid = await getNetPaid(members.map((m) => m.id), transaction);
    let removed = 0;
    let waiting = 0;

    for (const member of members) {
      if (netPaid.get(Number(member.id)).greaterThanOrEqualTo(member.amount_due)) continue;

      const unverified = await Contribution.count({
        where: { group_member_id: member.id, type: "payment", status: "pending" },
        transaction,
      });
      if (unverified) {
        waiting += 1;
        continue;
      }

      await member.update({ status: "removed", left_at: new Date() }, { transaction });
      await WithdrawalRequest.update(
        { status: "cancelled" },
        { where: { group_member_id: member.id, status: "requested" }, transaction }
      );
      removed += 1;
    }

    return { removed, waiting };
  });

  // Also retried whenever the refunds list is opened.
  await recordOwedRefunds(adminUser.id);
  return result;
}

export async function setPaymentDeadline(groupId, date) {
  return sequelize.transaction(async (transaction) => {
    const group = await lockOpenGroup(groupId, transaction);
    if (date < lagosToday()) throw new ApiError(400, "Choose today or a later date.");
    return group.update({ payment_deadline: date }, { transaction });
  });
}