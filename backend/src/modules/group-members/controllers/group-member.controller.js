import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";

import {
  joinGroupSchema,
  groupIdSchema,
} from "../validators/group-member.validator.js";

import * as groupMemberService from "../services/group-member.service.js";

function validate(schema, data) {
  const result = schema.safeParse(data);

  if (!result.success) {
    throw new ApiError(400, result.error.issues[0].message);
  }

  return result.data;
}

export const joinGroup = asyncHandler(async (req, res) => {
  const { groupId } = validate(groupIdSchema, req.params);
  const data = validate(joinGroupSchema, req.body);

  const membership = await groupMemberService.joinGroup(
    groupId,
    data,
    req.user
  );

  res.status(201).json({
    success: true,
    message: "You have successfully joined the purchasing group.",
    data: { membership },
  });
});

export const getGroupMembers = asyncHandler(async (req, res) => {
  const { groupId } = validate(groupIdSchema, req.params);

  const result = await groupMemberService.listGroupMembers(
    groupId,
    req.user
  );

  res.json({
    success: true,
    message: "Group members retrieved successfully.",
    data: result,
  });
});

export const getMyMemberships = asyncHandler(async (req, res) => {
  const memberships = await groupMemberService.getMyMemberships(
    req.user.id
  );

  res.json({
    success: true,
    message: "Your group memberships retrieved successfully.",
    data: { memberships },
  });
});