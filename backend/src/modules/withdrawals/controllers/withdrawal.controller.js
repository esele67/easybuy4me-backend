import { z } from "zod";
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
import { notifyAdmins } from "../../notifications/services/notification.service.js";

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

export const getReplacementVacancies = asyncHandler(async (req, res) => {
  const parsed = z.coerce.number().int().positive().optional().safeParse(
    req.query.product_id || undefined
  );
  if (!parsed.success) throw new ApiError(400, "Enter a valid product.");

  const group = z.coerce.number().int().positive().optional().safeParse(
    req.query.group_id || undefined
  );
  if (!group.success) throw new ApiError(400, "Enter a valid group.");

  const vacancies = await withdrawalService.listReplacementVacancies(req.user, {
    product_id: parsed.data,
    group_id: group.data,
  });

  res.json({
    success: true,
    message: "Replacement vacancies retrieved.",
    data: { vacancies },
  });
});

export const joinAsReplacement = asyncHandler(async (req, res) => {
  const { id } = validate(withdrawalIdSchema, req.params);

  const { terms_version } = validate(replacementJoinSchema, req.body);

  const result = await withdrawalService.joinAsReplacement(
    id,
    req.user,
    terms_version
  );

  // Runs only after the replacement transaction has committed. The old
  // member no longer blocks the group; the normal review rules still decide
  // whether the group qualifies.
  try {
    await evaluateGroupForMembership(result.replacementMembership.id);
  } catch (error) {
    console.error("Group re-evaluation after replacement failed:", error);
  }

  // Money still owed after an already-paid refund must not stay hidden.
  if (Number(result.unrefundedBalance) > 0) {
    try {
      await notifyAdmins({
        groupId: result.replacementMembership.group_id,
        title: "Refund balance outstanding",
        message:
          "A replaced member is owed more than the refund already paid. Open Withdrawals → Refunds to review it.",
        key: `outstanding-balance:${result.withdrawal.id}`,
      });
    } catch (error) {
      console.error("Outstanding balance notice failed:", error);
    }
  }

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
