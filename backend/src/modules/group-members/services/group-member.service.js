import { Op } from "sequelize";
import Decimal from "decimal.js";

import {
  sequelize,
  GroupMember,
  PurchasingGroup,
  Product,
} from "../../../models/index.js";

import ApiError from "../../../utils/ApiError.js";
import {
  assertCurrentVersion,
  currentTerms,
  recordAcceptance,
} from "../../group-leader/services/terms.service.js";

export async function joinGroup(groupId, data, currentUser) {
  return sequelize.transaction(async (transaction) => {
    // Lock the group so simultaneous joins cannot exceed its capacity.
    const group = await PurchasingGroup.findOne({
      where: {
        id: groupId,
        visibility: "everyone",
      },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!group) {
      throw new ApiError(404, "Purchasing group not found.");
    }

    if (group.status !== "open") {
      throw new ApiError(400, "This purchasing group is no longer open.");
    }

    if (group.approval_status !== "approved") {
      throw new ApiError(400, "This group is not available to join yet.");
    }

    if (data.quantity > group.max_units_per_member) {
      throw new ApiError(
        400,
        `You can only request a maximum of ${group.max_units_per_member} unit(s) in this group.`
      );
    }

    // Check whether this user already has a membership record.
    const existingMembership = await GroupMember.findOne({
      where: {
        group_id: group.id,
        user_id: currentUser.id,
      },
      transaction,
    });

    if (existingMembership) {
      throw new ApiError(
        409,
        "You already have a membership record for this group. Rejoining is not allowed."
      );
    }

    // Active and withdrawing memberships still reserve units.
    const existingMembers = await GroupMember.findAll({
      where: {
        group_id: group.id,
        status: {
          [Op.in]: ["active", "withdrawing"],
        },
      },
      attributes: ["quantity"],
      transaction,
    });

    const reservedQuantity = existingMembers.reduce(
      (total, member) => total + Number(member.quantity),
      0
    );

    const availableQuantity =
      Number(group.target_quantity) - reservedQuantity;

    if (data.quantity > availableQuantity) {
      throw new ApiError(
        400,
        `Only ${Math.max(availableQuantity, 0)} unit(s) are available in this group.`
      );
    }

    const amountDue = new Decimal(group.bulk_price)
      .mul(data.quantity)
      .toFixed(2);

    const terms = await currentTerms(group, transaction);
    assertCurrentVersion(terms, data.terms_version);
    await recordAcceptance(terms, currentUser.id, transaction);

    const membership = await GroupMember.create(
      {
        group_id: group.id,
        user_id: currentUser.id,
        full_name: currentUser.full_name,
        phone: currentUser.phone || null,
        quantity: data.quantity,
        amount_due: amountDue,
        status: "active",
        added_by: null,
        terms_accepted_at: new Date(),
        joined_at: new Date(),
        left_at: null,
      },
      { transaction }
    );

    return membership;
  });
}

export async function listGroupMembers(groupId, currentUser) {
  const role = String(currentUser?.role || "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  const isAdmin = [
    "admin",
    "administrator",
    "super_admin",
  ].includes(role);

  const group = await PurchasingGroup.findOne({
    where: { id: groupId, visibility: "everyone" },
    attributes: ["id", "name", "target_quantity", "status", "leader_id"],
  });

  if (!group) {
    throw new ApiError(404, "Purchasing group not found.");
  }

  const isLeader = Number(group.leader_id) === Number(currentUser.id);

  if (!isAdmin && !isLeader) {
    const ownMembership = await GroupMember.findOne({
      where: {
        group_id: groupId,
        user_id: currentUser.id,
        status: { [Op.in]: ["active", "withdrawing"] },
      },
      attributes: ["id"],
    });

    if (!ownMembership) {
      throw new ApiError(403, "You are not permitted to view these members.");
    }
  }

  const memberWhere = {
    group_id: groupId,
  };

  // Non-admins only see current members. Admins also see withdrawn history.
  if (!isAdmin) {
    memberWhere.status = {
      [Op.in]: ["active", "withdrawing"],
    };
  }

  const memberAttributes = [
    "id",
    "full_name",
    "quantity",
    "status",
    "joined_at",
  ];

  // Amounts are private to this group's leader and admins.
  if (isAdmin || isLeader) {
    memberAttributes.push("amount_due");
  }

  if (isAdmin) {
    memberAttributes.push("user_id", "phone", "left_at");
  }

  const members = await GroupMember.findAll({
    where: memberWhere,
    attributes: memberAttributes,
    order: [["joined_at", "ASC"]],
  });

  // Withdrawn members do not reserve units.
  const activeMembers = members.filter((member) =>
    ["active", "withdrawing"].includes(member.status)
  );

  const reservedQuantity = activeMembers.reduce(
    (total, member) => total + Number(member.quantity),
    0
  );

  return {
    group,
    members,
    summary: {
      target_quantity: Number(group.target_quantity),
      reserved_quantity: reservedQuantity,
      available_quantity: Math.max(
        Number(group.target_quantity) - reservedQuantity,
        0
      ),
      total_members: members.length,
      active_members: activeMembers.length,
      withdrawn_members: members.filter(
        (member) => member.status === "withdrawn"
      ).length,
    },
  };
}

export async function getMyMemberships(userId) {
  return GroupMember.findAll({
    where: {
      user_id: userId,
    },
    include: [
      {
        model: PurchasingGroup,
        as: "group",
        include: [
          {
            model: Product,
            as: "product",
            attributes: ["id", "name", "image_url", "unit"],
          },
        ],
      },
    ],
    order: [["joined_at", "DESC"]],
  });
}
