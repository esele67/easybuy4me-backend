import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";

import {
  requestWithdrawalSchema,
  withdrawalIdSchema,
  withdrawalQuerySchema,
  withdrawalDecisionSchema,
  replacementJoinSchema,
  extendReplacementSchema,
} from "../validators/withdrawal.validator.js";

import * as withdrawalService from "../services/withdrawal.service.js";
import { evaluateGroupForMembership } from "../../purchasing-groups/services/group-review.service.js";

function validate(schema, data) {
  const result = schema.safeParse(data);

  if (!result.success) {
    throw new ApiError(400, result.error.issues[0].message);
  }

  return result.data;
}

export const requestWithdrawal = asyncHandler(async (req, res) => {
  const data = validate(requestWithdrawalSchema, req.body);

  const withdrawal = await withdrawalService.requestWithdrawal(
    data.membership_id,
    data.reason,
    req.user
  );

  res.status(201).json({
    success: true,
    message: "Withdrawal request submitted successfully.",
    data: { withdrawal },
  });
});

export const getMyWithdrawalRequests = asyncHandler(async (req, res) => {
  const query = validate(withdrawalQuerySchema, req.query);

  const result = await withdrawalService.getMyWithdrawalRequests(
    req.user.id,
    query
  );

  res.json({
    success: true,
    message: "Your withdrawal requests retrieved successfully.",
    data: result,
  });
});

export const getWithdrawalRequests = asyncHandler(async (req, res) => {
  const query = validate(withdrawalQuerySchema, req.query);

  const result = await withdrawalService.listWithdrawalRequests(query);

  res.json({
    success: true,
    message: "Withdrawal requests retrieved successfully.",
    data: result,
  });
});

export const reviewWithdrawal = asyncHandler(async (req, res) => {
  const { id } = validate(withdrawalIdSchema, req.params);
  const { decision_note } = validate(
    withdrawalDecisionSchema,
    req.body
  );

  const decision = req.body.decision;

  if (!["approve", "reject"].includes(decision)) {
    throw new ApiError(400, "Decision must be approve or reject.");
  }

  const withdrawal = await withdrawalService.reviewWithdrawal(
    id,
    decision,
    decision_note,
    req.user
  );

  // A rejected request can leave the group ready for review.
  if (decision === "reject") {
    try {
      await evaluateGroupForMembership(withdrawal.group_member_id);
    } catch (error) {
      console.error("Group eligibility check failed:", error);
    }
  }

  res.json({
    success: true,
    message: `Withdrawal request ${
      decision === "approve" ? "approved" : "rejected"
    } successfully.`,
    data: { withdrawal },
  });
});

export const joinAsReplacement = asyncHandler(async (req, res) => {
  const { id } = validate(withdrawalIdSchema, req.params);

  validate(replacementJoinSchema, req.body);

  const result = await withdrawalService.joinAsReplacement(
    id,
    req.user
  );

  res.status(201).json({
    success: true,
    message: "You have successfully joined as a replacement member.",
    data: result,
  });
});

export const getOverdueWithdrawals = asyncHandler(async (req, res) => {
  const query = validate(withdrawalQuerySchema, req.query);

  const result = await withdrawalService.listOverdueWithdrawals(query);

  res.json({
    success: true,
    message: "Overdue replacement requests retrieved successfully.",
    data: result,
  });
});

export const extendReplacementDeadline = asyncHandler(async (req, res) => {
  const { id } = validate(withdrawalIdSchema, req.params);
  const data = validate(extendReplacementSchema, req.body);

  const withdrawal = await withdrawalService.extendReplacementDeadline(
    id,
    data.extension_days,
    data.extension_note,
    req.user
  );

  res.json({
    success: true,
    message: "Replacement deadline extended successfully.",
    data: { withdrawal },
  });
});