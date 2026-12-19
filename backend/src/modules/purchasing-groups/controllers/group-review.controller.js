import { z } from "zod";
import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";
import * as reviewService from "../services/group-review.service.js";
import * as deadlineService from "../services/payment-deadline.service.js";
import { notifyGroupMembers } from "../../notifications/services/notification.service.js";

function validate(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) throw new ApiError(400, result.error.issues[0].message);
  return result.data;
}

const idOf = (req) => validate(z.coerce.number().int().positive(), req.params.id);

const reviewSchema = z
  .object({
    decision: z.enum(["approve", "reject"]),
    note: z.string().trim().max(500).optional().nullable(),
  })
  .refine((data) => data.decision === "approve" || data.note?.length >= 5, {
    message: "Explain what needs correction (at least 5 characters).",
  });

const send = (res, message, data = {}) => res.json({ success: true, message, data });

export const getPendingReviews = asyncHandler(async (req, res) => {
  send(res, "Pending reviews retrieved.", { groups: await reviewService.listPendingReviews() });
});

export const reviewGroup = asyncHandler(async (req, res) => {
  const { decision, note } = validate(reviewSchema, req.body);
  const review = await reviewService.reviewGroup(idOf(req), decision, note, req.user);
  if (decision === "approve") {
    await notifyGroupMembers(review.group_id, {
      title: "Group approved",
      message: "Your group was approved. You can now place your order.",
      key: `approved:${review.id}`,
    });
  }
  send(res, decision === "approve" ? "Group approved." : "Group rejected and reopened.");
});

export const resubmitGroup = asyncHandler(async (req, res) => {
  await reviewService.resubmitGroup(idOf(req), req.user);
  send(res, "Group resubmitted for review.");
});

export const enforceDeadline = asyncHandler(async (req, res) => {
  const result = await deadlineService.enforceDeadline(idOf(req), req.user);
  send(
    res,
    `${result.removed} member(s) removed. ${result.waiting} skipped with unverified payments.`,
    result
  );
});

export const setPaymentDeadline = asyncHandler(async (req, res) => {
  const date = validate(z.iso.date("Choose a valid date."), req.body?.payment_deadline);
  await deadlineService.setPaymentDeadline(idOf(req), date);
  send(res, "Payment deadline updated.");
});