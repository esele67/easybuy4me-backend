import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";

import {
  submitContributionSchema,
  contributionIdSchema,
  contributionQuerySchema,
  rejectContributionSchema,
} from "../validators/contribution.validator.js";

import * as contributionService from "../services/contribution.service.js";
import { evaluateGroupForMembership } from "../../purchasing-groups/services/group-review.service.js";

function validate(schema, data) {
  const result = schema.safeParse(data);

  if (!result.success) {
    throw new ApiError(400, result.error.issues[0].message);
  }

  return result.data;
}

export const submitContribution = asyncHandler(async (req, res) => {
  const { membershipId } = req.params;

  const id = validate(
    contributionIdSchema,
    { id: membershipId }
  ).id;

  const data = validate(submitContributionSchema, req.body);

  const contribution = await contributionService.submitContribution(
    id,
    data,
    req.user
  );

  res.status(201).json({
    success: true,
    message: "Payment submitted. It is pending admin verification.",
    data: { contribution },
  });
});

export const getMyContributions = asyncHandler(async (req, res) => {
  const query = validate(contributionQuerySchema, req.query);

  const result = await contributionService.getMyContributions(
    req.user.id,
    query
  );

  res.json({
    success: true,
    message: "Your contributions retrieved successfully.",
    data: result,
  });
});

export const getPendingContributions = asyncHandler(async (req, res) => {
  const query = validate(contributionQuerySchema, req.query);

  const result = await contributionService.listPendingContributions(query);

  res.json({
    success: true,
    message: "Pending contributions retrieved successfully.",
    data: result,
  });
});

export const getApprovedContributions = asyncHandler(async (req, res) => {
  const query = validate(contributionQuerySchema, req.query);

  const result = await contributionService.listApprovedContributions(query);

  res.json({
    success: true,
    message: "Approved contributions retrieved successfully.",
    data: result,
  });
});

export const getGroupContributions = asyncHandler(async (req, res) => {
  const groupId = validate(contributionIdSchema, {
    id: req.params.groupId,
  }).id;

  const query = validate(contributionQuerySchema, req.query);

  const result = await contributionService.getGroupContributions(
    groupId,
    query
  );

  res.json({
    success: true,
    message: "Group contributions retrieved successfully.",
    data: result,
  });
});

export const verifyContribution = asyncHandler(async (req, res) => {
  const { id } = validate(contributionIdSchema, req.params);

  const contribution = await contributionService.verifyContribution(
    id,
    req.user
  );

  // The payment is already saved, so a failed check must not report an error.
  // Opening the group's details page runs the check again.
  try {
    await evaluateGroupForMembership(contribution.group_member_id);
  } catch (error) {
    console.error("Group eligibility check failed:", error);
  }

  res.json({
    success: true,
    message: "Contribution verified successfully.",
    data: { contribution },
  });
});

export const rejectContribution = asyncHandler(async (req, res) => {
  const { id } = validate(contributionIdSchema, req.params);

  const { rejection_reason } = validate(
    rejectContributionSchema,
    req.body
  );

  const contribution = await contributionService.rejectContribution(
    id,
    rejection_reason,
    req.user
  );

  res.json({
    success: true,
    message: "Contribution rejected successfully.",
    data: { contribution },
  });
});