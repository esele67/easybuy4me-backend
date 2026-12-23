import Decimal from "decimal.js";
import {
  GroupMember,
  Order,
  Product,
  PurchasingGroup,
  User,
  WithdrawalRequest,
} from "../../../models/index.js";
import { GroupReview } from "../../../models/groupReview.js";
import ApiError from "../../../utils/ApiError.js";
import { ExtensionRequest, AppSetting } from "../../../models/phase3.js";
import { getNetPaid } from "../../group-members/services/payment-summary.js";
import { evaluateGroup } from "./group-review.service.js";
import { lagosToday } from "../../contributions/services/refund.service.js";
import {
  getGroupActivity,
  getMemberGroupActivity,
} from "../../group-leader/services/leader.service.js";

const CURRENT = ["active", "withdrawing"];
const productInclude = {
  model: Product,
  as: "product",
  attributes: ["id", "name", "image_url", "unit"],
};

const latestReview = (groupId) =>
  GroupReview.findOne({ where: { group_id: groupId }, order: [["id", "DESC"]] });

export async function getGroupDetails(groupId, user) {
  const findGroup = () =>
    PurchasingGroup.findByPk(groupId, {
      include: [
        productInclude,
        { model: User, as: "leader", attributes: ["id", "full_name", "phone", "profile_picture_url"] },
      ],
    });

  let group = await findGroup();
  if (!group) throw new ApiError(404, "Purchasing group not found.");

  const isAdmin = ["admin", "super_admin"].includes(user.role);
  const isLeader = Number(group.leader_id) === Number(user.id);
  const all = await GroupMember.findAll({
    where: { group_id: group.id },
    order: [["joined_at", "ASC"]],
  });
  const isMember = all.some(
    (m) => Number(m.user_id) === Number(user.id) && CURRENT.includes(m.status)
  );

  if (!isAdmin && !isLeader && !isMember) {
    throw new ApiError(403, "You are not permitted to view this group.");
  }

  // Catches groups that became eligible without a payment being verified.
  if (await evaluateGroup(group.id)) group = await findGroup();

  // Left undefined for an admin who neither leads nor belongs to the group.
  let activity;
  if (isMember) {
    activity = await getMemberGroupActivity(group.id, user);
  } else if (isLeader) {
    activity = await getGroupActivity(group.id, user, { detailsView: true });
  }

  const seesAmounts = isAdmin || isLeader;
  const ids = all.map((m) => m.id);
  const netPaid = await getNetPaid(ids);
  const requests = await WithdrawalRequest.findAll({
    where: { group_member_id: ids, status: ["requested", "awaiting_replacement"] },
    attributes: ["group_member_id"],
  });
  const withdrawing = new Set(requests.map((r) => Number(r.group_member_id)));

  const current = all.filter((m) => CURRENT.includes(m.status));
  const isPaid = (m) => netPaid.get(Number(m.id)).greaterThanOrEqualTo(m.amount_due);
  const paidCount = current.filter(isPaid).length;
  const outstandingOf = (m) =>
    ["withdrawn", "removed"].includes(m.status)
      ? new Decimal(0)
      : Decimal.max(new Decimal(m.amount_due).minus(netPaid.get(Number(m.id))), 0);

  const paymentStatus = (m) => {
    if (["withdrawn", "removed"].includes(m.status)) return m.status;
    if (m.status === "withdrawing" || withdrawing.has(Number(m.id))) {
      return "withdrawal_requested";
    }
    if (isPaid(m)) return "paid";
    return netPaid.get(Number(m.id)).greaterThan(0) ? "partially_paid" : "yet_to_pay";
  };

  // Members without an account have no picture and keep their initials.
  const accounts = await User.findAll({
    where: { id: all.map((m) => m.user_id).filter(Boolean) },
    attributes: ["id", "profile_picture_url"],
  });
  const pictureOf = new Map(accounts.map((u) => [Number(u.id), u.profile_picture_url]));

  // Money fields are only added for the leader, admins, or the member's own row.
  const members = (seesAmounts ? all : current).map((m) => {
    const isYou = Number(m.user_id) === Number(user.id);
    const row = {
      id: m.id,
      full_name: m.full_name,
      profile_picture_url: pictureOf.get(Number(m.user_id)) || null,
      quantity: m.quantity,
      membership_status: m.status,
      payment_status: paymentStatus(m),
      is_you: isYou,
    };

    if (seesAmounts || isYou) {
      row.amount_due = m.amount_due;
      row.amount_paid = netPaid.get(Number(m.id)).toFixed(2);
      row.outstanding = outstandingOf(m).toFixed(2);
    }

    return row;
  });

  const reviews = await GroupReview.findAll({
    where: { group_id: group.id },
    order: [["id", "DESC"]],
  });
  const review = reviews[0];
  const reviewerIds = reviews.map((r) => r.reviewed_by).filter(Boolean);
  const reviewers = await User.findAll({
    where: { id: reviewerIds },
    attributes: ["id", "full_name"],
  });
  const nameOf = (id) =>
    reviewers.find((u) => Number(u.id) === Number(id))?.full_name || null;
  const isOpen = group.status === "open";

  const mine = all.find((m) => Number(m.user_id) === Number(user.id) && m.status === "active");
  const myOrder = mine && (await Order.findOne({ where: { active_membership_id: mine.id } }));
  const extensions = seesAmounts
    ? await ExtensionRequest.findAll({ where: { group_id: group.id }, order: [["id", "DESC"]] })
    : [];
  const pickup = await AppSetting.findOne({ where: { name: "pickup_location" } });
  const editKeys = [
    "name", "description", "product_id", "regular_price", "bulk_price", "target_quantity",
    "max_units_per_member", "payment_deadline", "expected_delivery_date",
    "withdrawals_allowed", "replacement_period_days", "penalty_amount",
  ];

  return {
    pickup_location: pickup?.value || "",
    my_order: myOrder ? { reference: myOrder.reference, status: myOrder.status } : null,
    my_membership_id: mine?.id || null,
    extensions,
    settings: isAdmin ? Object.fromEntries(editKeys.map((key) => [key, group[key]])) : null,
    actions: {
      can_order:
        Boolean(mine) && !myOrder && isPaid(mine) &&
        group.status === "completed" && review?.status === "approved",
      can_request_extension:
        isLeader && isOpen && Boolean(group.payment_deadline) &&
        !extensions.some((e) => e.status === "pending"),
      can_review: seesAmounts && group.status === "completed" && review?.status === "pending",
      can_resubmit: seesAmounts && isOpen && review?.status === "rejected",
      can_set_deadline: isAdmin && isOpen,
      can_enforce_deadline:
        isAdmin &&
        isOpen &&
        Boolean(group.payment_deadline) &&
        group.payment_deadline < lagosToday(),
    },
    history: seesAmounts
      ? reviews.map((r) => ({
          id: r.id,
          status: r.status,
          reviewed_at: r.reviewed_at,
          reviewer: nameOf(r.reviewed_by),
          note: r.note,
        }))
      : [],
    viewer: { is_admin: isAdmin, is_leader: isLeader, can_see_amounts: seesAmounts },
    group: {
      id: group.id,
      name: group.name,
      status: group.status,
      target_quantity: Number(group.target_quantity),
      payment_deadline: group.payment_deadline,
      leader_name: group.leader?.full_name || null,
      leader_phone: group.leader?.phone || null,
      leader_profile_picture_url: group.leader?.profile_picture_url || null,
      product: group.product,
    },
    summary: {
      reserved_quantity: current.reduce((sum, m) => sum + Number(m.quantity), 0),
      member_count: current.length,
      paid_count: paidCount,
      unpaid_count: current.length - paidCount,
      // Based on people, so it cannot reveal anyone's amount.
      progress_percent: current.length ? Math.round((paidCount / current.length) * 100) : 0,
    },
    review: review
      ? {
          status: review.status,
          reviewed_at: review.reviewed_at,
          note: seesAmounts ? review.note : null,
        }
      : null,
    activity,
    members,
  };
}

export async function listLedGroups(userId) {
  const groups = await PurchasingGroup.findAll({
    where: { leader_id: userId },
    include: [productInclude],
    order: [["createdAt", "DESC"]],
  });

  return Promise.all(
    groups.map(async (group) => ({
      id: group.id,
      name: group.name,
      status: group.status,
      product: group.product,
      review_status: (await latestReview(group.id))?.status || null,
    }))
  );
}