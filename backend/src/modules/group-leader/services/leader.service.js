import Decimal from "decimal.js";
import {
  Contribution,
  Delivery,
  GroupMember,
  Order,
  Product,
  PurchasingGroup,
  User,
  WithdrawalRequest,
} from "../../../models/index.js";
import { GroupReview } from "../../../models/groupReview.js";
import { WithdrawalResolution } from "../../../models/withdrawalResolution.js";
import ApiError from "../../../utils/ApiError.js";
import { notify } from "../../notifications/services/notification.service.js";
import { summarizeMoney } from "./calculations.js";

const CURRENT = ["active", "withdrawing"];
const same = (a, b) => Number(a) === Number(b);

// Ownership comes from leader_id, never from the account's role.
async function ledGroup(groupId, user) {
  const group = await PurchasingGroup.findByPk(groupId, {
    include: [
      {
        model: Product,
        as: "product",
        attributes: ["id", "name", "image_url", "unit"],
      },
    ],
  });

  if (!group) throw new ApiError(404, "Purchasing group not found.");
  if (!same(group.leader_id, user.id)) {
    throw new ApiError(403, "Only this group's leader can see this.");
  }

  return group;
}

// Everything about the given groups in a fixed number of queries.
async function loadGroupData(groupIds) {
  const members = await GroupMember.findAll({
    where: { group_id: groupIds },
  });

  const memberIds = members.map((m) => m.id);

  const [records, withdrawals, resolutions, reviews, orders] =
    await Promise.all([
      Contribution.findAll({
        where: { group_member_id: memberIds },
      }),
      WithdrawalRequest.findAll({
        where: { group_member_id: memberIds },
        order: [["id", "DESC"]],
      }),
      WithdrawalResolution.findAll({
        where: { group_id: groupIds },
        order: [["id", "DESC"]],
      }),
      GroupReview.findAll({
        where: { group_id: groupIds },
        order: [["id", "DESC"]],
      }),
      Order.findAll({
        where: { group_id: groupIds },
        order: [["id", "DESC"]],
      }),
    ]);

  return { members, records, withdrawals, resolutions, reviews, orders };
}

function summarizeGroup(group, data) {
  const members = data.members.filter((m) => same(m.group_id, group.id));
  const current = members.filter((m) => CURRENT.includes(m.status));
  const reserved = current.reduce(
    (sum, m) => sum + Number(m.quantity),
    0
  );

  const review = data.reviews.find((r) => same(r.group_id, group.id));
  const orders = data.orders.filter(
    (o) => same(o.group_id, group.id) && o.status !== "cancelled"
  );
  const priced = group.approval_status === "approved";

  return {
    id: group.id,
    name: group.name,
    status: group.status,
    review_status: review?.status || null,
    review_note: review?.note || null,
    product: group.product || null,
    approval_status: group.approval_status,
    approval_note: group.approval_note || null,
    group_price: priced ? group.bulk_price : null,
    payment_deadline: group.payment_deadline,
    target_quantity: Number(group.target_quantity),
    reserved_quantity: reserved,
    target_value: priced
      ? new Decimal(group.bulk_price)
          .mul(group.target_quantity)
          .toFixed(2)
      : null,
    reserved_value: priced
      ? new Decimal(group.bulk_price).mul(reserved).toFixed(2)
      : null,
    member_count: current.length,
    money: summarizeMoney(members, data.records),
    orders_placed: orders.length,
    orders_completed: orders.filter((o) => o.status === "completed").length,
  };
}

function actionsFor(summary, data, userId) {
  const actions = [];

  const add = (type, message) =>
    actions.push({
      type,
      group_id: summary.id,
      group_name: summary.name,
      message,
    });

  const members = data.members.filter((m) =>
    same(m.group_id, summary.id)
  );
  const ids = new Set(members.map((m) => Number(m.id)));

  if (summary.approval_status === "pending") {
    add(
      "awaiting_approval",
      "Waiting for Admin to set the group price and approve your request."
    );
    return actions;
  }

  if (summary.approval_status === "rejected") {
    add(
      "request_rejected",
      summary.approval_note || "Admin declined this request."
    );
    return actions;
  }

  if (summary.status === "open") {
    const owing = (m) =>
      CURRENT.includes(m.status) &&
      Number(summarizeMoney([m], data.records).outstanding) > 0;

    const mine = members.find(
      (m) => same(m.user_id, userId) && owing(m)
    );

    if (mine) {
      add("pay_own_share", "You have not paid for your own place yet.");
    }

    const unpaid = members.filter(
      (m) => !same(m.user_id, userId) && owing(m)
    );

    if (unpaid.length) {
      add(
        "unpaid_members",
        `${unpaid.length} member(s) have not paid in full.`
      );
    }
  }

  for (const withdrawal of data.withdrawals) {
    if (
      withdrawal.status !== "awaiting_replacement" ||
      !ids.has(Number(withdrawal.group_member_id))
    ) {
      continue;
    }

    const reported = data.resolutions.find(
      (r) =>
        same(r.withdrawal_request_id, withdrawal.id) &&
        r.status !== "rejected"
    );

    const overdue =
      withdrawal.replacement_deadline &&
      new Date(withdrawal.replacement_deadline) < new Date();

    if (reported?.status === "info_requested") {
      add("admin_needs_information", "Admin asked for more information.");
    } else if (reported?.status === "reduction_approved") {
      add("confirm_reduction", "Confirm the approved quantity reduction.");
    } else if (reported) {
      continue;
    } else if (overdue) {
      add(
        "replacement_overdue",
        "The replacement period has ended. Report it to Admin."
      );
    } else {
      add("find_replacement", "A withdrawn place needs a replacement.");
    }
  }

  if (
    summary.review_status === "pending" &&
    summary.status === "completed"
  ) {
    add("awaiting_review", "This group is ready and waiting for review.");
  }

  if (
    summary.review_status === "rejected" &&
    summary.status === "open"
  ) {
    add(
      "review_rejected",
      summary.review_note || "The last review was not approved."
    );
  }

  return actions;
}

export async function getDashboard(userId) {
  const include = [
    {
      model: Product,
      as: "product",
      attributes: ["id", "name", "image_url", "unit"],
    },
  ];

  const [led, memberships] = await Promise.all([
    PurchasingGroup.findAll({
      where: { leader_id: userId },
      include,
      order: [["id", "DESC"]],
    }),
    GroupMember.findAll({
      where: { user_id: userId },
    }),
  ]);

  const data = await loadGroupData(led.map((g) => g.id));
  const groups = led.map((g) => summarizeGroup(g, data));
  const actions = groups.flatMap((g) => actionsFor(g, data, userId));

  // Groups joined as an ordinary member (the user's own groups are counted above).
  const ledIds = new Set(led.map((g) => Number(g.id)));
  const joined = memberships.filter(
    (m) => !ledIds.has(Number(m.group_id))
  );

  const personalRecords = await Contribution.findAll({
    where: {
      group_member_id: memberships.map((m) => m.id),
    },
  });

  return {
    stats: {
      groups_led: groups.length,
      groups_joined: joined.filter((m) =>
        CURRENT.includes(m.status)
      ).length,
      total_members: groups.reduce(
        (sum, g) => sum + g.member_count,
        0
      ),
      active_groups: groups.filter(
        (g) =>
          g.status === "open" &&
          g.approval_status === "approved"
      ).length,
      awaiting_approval: groups.filter(
        (g) => g.approval_status === "pending"
      ).length,
      awaiting_review: groups.filter(
        (g) =>
          g.status === "completed" &&
          g.review_status === "pending"
      ).length,
      needing_attention: new Set(
        actions
          .filter(
            (a) =>
              !["awaiting_review", "awaiting_approval"].includes(a.type)
          )
          .map((a) => String(a.group_id))
      ).size,
    },
    my_money: summarizeMoney(memberships, personalRecords),
    groups,
    actions,
  };
}

export async function getGroupOverview(groupId, user) {
  const group = await ledGroup(groupId, user);
  const data = await loadGroupData([group.id]);
  const summary = summarizeGroup(group, data);

  // The leader's own place in the group, which they pay for like everyone else.
  const own = data.members.find(
    (m) =>
      same(m.group_id, group.id) &&
      same(m.user_id, user.id)
  );

  const me = own
    ? {
        membership_id: own.id,
        quantity: own.quantity,
        status: own.status,
        money: summarizeMoney([own], data.records),
      }
    : null;

  return {
    group: summary,
    me,
    actions: actionsFor(summary, data, user.id),
  };
}

export async function getGroupMembers(groupId, user) {
  // Verify that the requester is the actual leader of this group.
  const group = await ledGroup(groupId, user);

  // Retrieve member records and their registered phone numbers.
  // Phone numbers are returned only through this leader-only endpoint.
  const members = await GroupMember.findAll({
    where: { group_id: group.id },
    include: [
      {
        model: User,
        as: "user",
        attributes: ["id", "phone", "profile_picture_url"],
        required: false,
      },
    ],
  });

  const records = await Contribution.findAll({
    where: {
      group_member_id: members.map((m) => m.id),
    },
  });

  return members.map((m) => ({
    id: m.id,
    full_name: m.full_name,
    phone: m.user?.phone || null,
    profile_picture_url: m.user?.profile_picture_url || null,
    quantity: m.quantity,
    status: m.status,
    joined_at: m.joined_at,
    left_at: m.left_at,
    money: summarizeMoney([m], records),
  }));
}

export async function getGroupWithdrawals(groupId, user) {
  const group = await ledGroup(groupId, user);
  const data = await loadGroupData([group.id]);

  const name = (id) =>
    data.members.find((m) => same(m.id, id))?.full_name || null;

  return data.withdrawals.map((w) => {
    const refunds = data.records.filter(
      (r) =>
        r.type === "refund" &&
        same(r.withdrawal_request_id, w.id)
    );

    const resolution = data.resolutions.find(
      (r) => same(r.withdrawal_request_id, w.id)
    );

    const refundStatus = refunds.some(
      (r) => r.status === "pending"
    )
      ? "pending"
      : refunds.some((r) => r.status === "confirmed")
        ? "paid"
        : "none";

    return {
      id: w.id,
      membership_id: w.group_member_id,
      member_name: name(w.group_member_id),
      status: w.status,
      reason: w.reason,
      requested_at: w.requested_at,
      approved_at: ["awaiting_replacement", "completed"].includes(w.status)
        ? w.decided_at
        : null,
      replacement_deadline: w.replacement_deadline,
      replacement_name: w.replacement_member_id
        ? name(w.replacement_member_id)
        : null,
      refund_status: refundStatus,
      resolution: resolution
        ? {
            id: resolution.id,
            status: resolution.status,
            note: resolution.decision_note,
          }
        : null,
    };
  });
}

// Read only. Phone numbers are available to the leader only in their own group's members list.
export async function getGroupOrders(groupId, user) {
  const group = await ledGroup(groupId, user);

  const orders = await Order.findAll({
    where: { group_id: group.id },
    order: [["id", "DESC"]],
  });

  const [members, deliveries] = await Promise.all([
    GroupMember.findAll({
      where: { group_id: group.id },
      attributes: ["id", "full_name"],
    }),
    Delivery.findAll({
      where: { order_id: orders.map((o) => o.id) },
    }),
  ]);

  return orders.map((o) => {
    const delivery = deliveries.find(
      (d) =>
        same(d.order_id, o.id) &&
        same(d.group_member_id, o.group_member_id)
    );

    return {
      id: o.id,
      reference: o.reference,
      member_name:
        members.find((m) => same(m.id, o.group_member_id))
          ?.full_name || null,
      quantity: o.quantity_ordered,
      total: o.expected_total_cost,
      status: o.status,
      expected_delivery_date: o.expected_delivery_date,
      method: delivery?.method || null,
      delivery_status: delivery?.status || null,
    };
  });
}

// Built from existing records, so it includes history from before this feature.
// Callers must authorize the requester first. Passing viewerId produces the
// Group Details version: payment events also name the payer, and other
// members' order references are left out. No event carries amounts or phones.
function buildGroupActivity(group, data, { viewerId = null } = {}) {
  const forDetails = viewerId !== null;
  const member = (id) => data.members.find((m) => same(m.id, id));
  const name = (id) => member(id)?.full_name || "A member";
  const isViewer = (id) => same(member(id)?.user_id, viewerId);

  const events = [
    {
      at: group.createdAt,
      type: "group",
      message: "Group created.",
    },
  ];

  const add = (at, type, message, extra = {}) =>
    at && events.push({ at, type, message, ...extra });

  if (group.approval_status !== "pending") {
    add(
      group.approved_at,
      "group",
      group.approval_status === "approved"
        ? "Admin approved the group and set its price."
        : "Admin declined the request."
    );
  }

  for (const m of data.members) {
    add(
      m.joined_at,
      "member",
      `${m.full_name} joined with ${m.quantity} unit(s).`
    );
    add(
      m.left_at,
      "member",
      `${m.full_name} left the group.`
    );
  }

  for (const r of data.records.filter(
    (c) => c.status === "confirmed"
  )) {
    const verb =
      r.type === "payment" ? "Payment from" : "Refund paid to";

    add(
      r.verified_at || r.createdAt,
      r.type,
      `${verb} ${name(r.group_member_id)} confirmed.`,
      // The member page words payment events from these two fields.
      forDetails && r.type === "payment"
        ? {
            member_name: name(r.group_member_id),
            is_you: isViewer(r.group_member_id),
          }
        : {}
    );
  }

  for (const w of data.withdrawals) {
    add(
      w.requested_at,
      "withdrawal",
      `${name(w.group_member_id)} asked to withdraw.`
    );
    add(
      w.decided_at,
      "withdrawal",
      `Admin decided ${name(w.group_member_id)}'s withdrawal.`
    );
  }

  for (const r of data.resolutions) {
    add(
      r.createdAt,
      "resolution",
      "An unresolved replacement was reported to Admin."
    );
  }

  for (const r of data.reviews) {
    add(
      r.reviewed_at || r.createdAt,
      "review",
      `Group review: ${r.status}.`
    );
  }

  for (const o of data.orders) {
    const showReference = !forDetails || isViewer(o.group_member_id);

    add(
      o.createdAt,
      "order",
      `${name(o.group_member_id)} placed ${
        showReference ? `order ${o.reference}` : "an order"
      }.`
    );
  }

  return events
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, 100);
}

// Leader only. detailsView is used by the Group Details page.
export async function getGroupActivity(groupId, user, { detailsView = false } = {}) {
  const group = await ledGroup(groupId, user);
  const data = await loadGroupData([group.id]);

  return buildGroupActivity(group, data, {
    viewerId: detailsView ? user.id : null,
  });
}

// For people who currently hold a place in the group.
export async function getMemberGroupActivity(groupId, user) {
  const group = await PurchasingGroup.findByPk(groupId);
  if (!group) throw new ApiError(404, "Purchasing group not found.");

  const membership = await GroupMember.findOne({
    where: { group_id: group.id, user_id: user.id, status: CURRENT },
  });
  if (!membership) {
    throw new ApiError(403, "Only this group's members can see its activity.");
  }

  const data = await loadGroupData([group.id]);

  return buildGroupActivity(group, data, { viewerId: user.id });
}

/**
 * Invites a registered member, found only by an exact email or phone, to take
 * an open place. The answer is the same whether or not an account exists.
 */
export async function inviteReplacement(
  groupId,
  withdrawalId,
  { email, phone },
  user
) {
  const group = await ledGroup(groupId, user);
  const withdrawal = await WithdrawalRequest.findByPk(withdrawalId);
  const member =
    withdrawal &&
    (await GroupMember.findByPk(withdrawal.group_member_id));

  if (!member || !same(member.group_id, group.id)) {
    throw new ApiError(404, "Withdrawal request not found.");
  }

  if (
    withdrawal.status !== "awaiting_replacement" ||
    group.status !== "open"
  ) {
    throw new ApiError(
      400,
      "This place is not open for a replacement."
    );
  }

  const found = await User.findOne({
    where: {
      ...(email
        ? { email: email.trim().toLowerCase() }
        : { phone: phone.trim() }),
      status: "active",
    },
    attributes: ["id", "role"],
  });

  const isMember =
    found &&
    (await GroupMember.count({
      where: { group_id: group.id, user_id: found.id },
    }));

  if (
    found &&
    !isMember &&
    ["member", "group_leader"].includes(found.role)
  ) {
    await notify([found.id], {
      groupId: group.id,
      title: "A place is open in a group",
      message: `You are invited to take a place in ${group.name}. Open the replacement places to view the terms.`,
      key: `invite:${withdrawal.id}`,
    });
  }
}