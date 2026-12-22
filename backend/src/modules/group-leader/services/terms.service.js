import { sequelize, GroupMember, PurchasingGroup } from "../../../models/index.js";
import { GroupTerms, GroupTermsAcceptance } from "../../../models/groupLeader.js";
import ApiError from "../../../utils/ApiError.js";
import { buildTermsSnapshot, hashTerms } from "./calculations.js";

/**
 * The version matching the group's settings right now. A new version is saved
 * whenever they differ from the last one, so no edit path can be missed.
 * The caller must hold a lock on the group.
 */
export async function currentTerms(group, transaction) {
  const latest = await GroupTerms.findOne({
    where: { group_id: group.id },
    order: [["version", "DESC"]],
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  const snapshot = buildTermsSnapshot(group);
  const hash = hashTerms(snapshot);
  if (latest?.content_hash === hash) return latest;

  return GroupTerms.create(
    { group_id: group.id, version: (latest?.version || 0) + 1, content_hash: hash, snapshot },
    { transaction }
  );
}

export function assertCurrentVersion(terms, version) {
  if (version !== undefined && Number(version) !== Number(terms.version)) {
    throw new ApiError(409, "The group terms have changed. Review them again before continuing.");
  }
}

export async function recordAcceptance(terms, userId, transaction) {
  await GroupTermsAcceptance.findOrCreate({
    where: { terms_id: terms.id, user_id: userId },
    defaults: { group_id: terms.group_id, accepted_at: new Date() },
    transaction,
  });
}

async function withLockedGroup(groupId, run) {
  return sequelize.transaction(async (transaction) => {
    const group = await PurchasingGroup.findByPk(groupId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!group) throw new ApiError(404, "Purchasing group not found.");
    return run(group, transaction);
  });
}

export function getTerms(groupId, user) {
  return withLockedGroup(groupId, async (group, transaction) => {
    const membership = await GroupMember.findOne({
      where: { group_id: group.id, user_id: user.id },
      transaction,
    });
    const allowed =
      group.visibility === "everyone" ||
      membership ||
      Number(group.leader_id) === Number(user.id) ||
      ["admin", "super_admin"].includes(user.role);
    if (!allowed) throw new ApiError(404, "Purchasing group not found.");
    // Terms exist once Admin has approved the group and its price.
    if (group.approval_status !== "approved") throw new ApiError(404, "Purchasing group not found.");

    const terms = await currentTerms(group, transaction);
    const accepted = await GroupTermsAcceptance.findAll({
      where: { group_id: group.id, user_id: user.id },
      order: [["id", "DESC"]],
      transaction,
    });
    const hasCurrent = accepted.some((a) => Number(a.terms_id) === Number(terms.id));

    return {
      version: terms.version,
      terms: terms.snapshot,
      has_accepted_current: hasCurrent,
      needs_acceptance: Boolean(membership && membership.status === "active" && !hasCurrent),
      last_accepted_at: accepted[0]?.accepted_at || null,
    };
  });
}

export function acceptTerms(groupId, version, user) {
  return withLockedGroup(groupId, async (group, transaction) => {
    const membership = await GroupMember.findOne({
      where: { group_id: group.id, user_id: user.id, status: ["active", "withdrawing"] },
      transaction,
    });
    if (!membership) throw new ApiError(403, "Only members of this group can accept its terms.");

    const terms = await currentTerms(group, transaction);
    assertCurrentVersion(terms, version);
    await recordAcceptance(terms, user.id, transaction);
    return { version: terms.version };
  });
}
