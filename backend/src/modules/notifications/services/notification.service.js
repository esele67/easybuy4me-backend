import { GroupMember, PurchasingGroup, User } from "../../../models/index.js";
import { Notification } from "../../../models/phase3.js";
import { getNetPaid } from "../../group-members/services/payment-summary.js";
import { lagosToday } from "../../contributions/services/refund.service.js";

// Email can be added here later. dedupe_key stops repeats.
// Returns how many notifications were newly created.
export async function notify(userIds, { groupId, title, message, key }) {
  let created = 0;
  for (const userId of new Set(userIds.filter(Boolean).map(Number))) {
    const [, isNew] = await Notification.findOrCreate({
      where: { user_id: userId, dedupe_key: key },
      defaults: { group_id: groupId, title, message },
    });
    if (isNew) created += 1;
  }
  return created;
}

export async function notifyAdmins(payload) {
  const admins = await User.findAll({
    where: { role: ["admin", "super_admin"], status: "active" },
    attributes: ["id"],
  });
  await notify(admins.map((a) => a.id), payload);
}

export async function notifyGroupMembers(groupId, payload) {
  const members = await GroupMember.findAll({
    where: { group_id: groupId, status: "active" },
    attributes: ["user_id"],
  });
  await notify(members.map((m) => m.user_id), { groupId, ...payload });
}

// Reminders are created when a user checks, so no scheduler is needed.
async function createDeadlineReminders(userId) {
  const memberships = await GroupMember.findAll({
    where: { user_id: userId, status: "active" },
  });
  const led = await PurchasingGroup.findAll({ where: { leader_id: userId }, attributes: ["id"] });
  const groups = await PurchasingGroup.findAll({
    where: {
      id: [...memberships.map((m) => m.group_id), ...led.map((g) => g.id)],
      status: "open",
    },
  });
  const netPaid = await getNetPaid(memberships.map((m) => m.id));
  const today = Date.parse(lagosToday());

  for (const group of groups) {
    if (!group.payment_deadline) continue;
    const days = Math.round((Date.parse(group.payment_deadline) - today) / 86400000);
    const stage = [0, 1, 3, 7].find((limit) => days <= limit);
    if (days < 0 || stage === undefined) continue;

    const membership = memberships.find((m) => Number(m.group_id) === Number(group.id));
    const unpaid =
      membership && netPaid.get(Number(membership.id)).lessThan(membership.amount_due);
    const isLeader = Number(group.leader_id) === Number(userId);
    const when = days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;

    let message = `The payment deadline for ${group.name} is ${when} (${group.payment_deadline}).`;
    if (unpaid) message += " Complete your payment to keep your place.";
    if (isLeader) message += " As leader, you can request an extension.";

    await notify([userId], {
      groupId: group.id,
      title: "Payment deadline approaching",
      message,
      key: `deadline:${group.id}:${group.payment_deadline}:${stage}`,
    });
  }
}

export async function listNotifications(userId) {
  await createDeadlineReminders(userId);

  const [notifications, unread] = await Promise.all([
    Notification.findAll({ where: { user_id: userId }, order: [["id", "DESC"]], limit: 30 }),
    Notification.count({ where: { user_id: userId, read_at: null } }),
  ]);
  return { notifications, unread };
}

export const markAllRead = (userId) =>
  Notification.update({ read_at: new Date() }, { where: { user_id: userId, read_at: null } });