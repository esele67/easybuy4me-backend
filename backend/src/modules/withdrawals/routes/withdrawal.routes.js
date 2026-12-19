import { Router } from "express";

import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";
import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";
import { WithdrawalResolution } from "../../../models/withdrawalResolution.js";
import { requestWithdrawalSchema } from "../validators/withdrawal.validator.js";
import * as memberService from "../services/member-withdrawal.service.js";
import * as adminService from "../services/withdrawal-admin.service.js";
import { z } from "zod";

import {
  getMyWithdrawalRequests,
  getWithdrawalRequests,
  joinAsReplacement,
  getReplacementVacancies,
  getOverdueWithdrawals,
  extendReplacementDeadline,
} from "../controllers/withdrawal.controller.js";

const router = Router();

router.use(authenticate);

// A replacement cannot join while the admin is settling this withdrawal.
const blockDuringResolution = asyncHandler(async (req, res, next) => {
  const open = await WithdrawalResolution.findOne({
    where: {
      withdrawal_request_id: Number(req.params.id) || 0,
      status: ["pending_admin_review", "info_requested", "refund_approved", "refund_completed", "reduction_approved"],
    },
  });
  if (open) throw new ApiError(409, "This place is being settled and is not available.");
  next();
});

router.post("/", authorize("member", "group_leader"), asyncHandler(async (req, res) => {
  const result = requestWithdrawalSchema.safeParse(req.body);
  if (!result.success) throw new ApiError(400, result.error.issues[0].message);
  const withdrawal = await memberService.requestWithdrawal(result.data, req.user);
  res.status(201).json({
    success: true,
    message: "Withdrawal request submitted successfully.",
    data: { withdrawal },
  });
}));

router.get("/overview", asyncHandler(async (req, res) => {
  res.json({ success: true, data: await memberService.getOverview(req.user.id) });
}));

const bankSchema = z.object({
  bank_name: z.string().trim().min(2).max(100),
  account_name: z.string().trim().min(2).max(150),
  account_number: z.string().regex(/^\d{10}$/, "Account numbers have 10 digits."),
});

router.get("/bank-details", asyncHandler(async (req, res) => {
  res.json({ success: true, data: await memberService.getBank(req.user.id) });
}));

router.put("/bank-details", asyncHandler(async (req, res) => {
  const result = bankSchema.safeParse(req.body);
  if (!result.success) throw new ApiError(400, result.error.issues[0].message);
  await memberService.saveBank(req.user.id, result.data);
  res.json({ success: true, message: "Refund account saved." });
}));

// Open places a member can take over. Declared before the "/:id" routes.
router.get(
  "/replacement-vacancies",
  authorize("member", "group_leader"),
  getReplacementVacancies
);

router.get("/me", getMyWithdrawalRequests);
router.get("/overdue", authorize("admin", "super_admin"), getOverdueWithdrawals);
router.get("/", authorize("admin", "super_admin"), getWithdrawalRequests);
router.get("/:id/detail", authorize("admin", "super_admin"), asyncHandler(async (req, res) => {
  res.json({ success: true, data: await adminService.detail(Number(req.params.id) || 0) });
}));

router.patch("/:id/review", authorize("admin", "super_admin"), asyncHandler(async (req, res) => {
  const result = z.object({
    decision: z.enum(["approve", "reject"]),
    penalty_amount: z.coerce.number().min(0).optional(),
    note: z.string().trim().max(500).optional().nullable(),
  }).safeParse(req.body);
  if (!result.success) throw new ApiError(400, result.error.issues[0].message);

  const { decision, penalty_amount, note } = result.data;
  const id = Number(req.params.id) || 0;
  if (decision === "reject") {
    await adminService.reject(id, note, req.user);
    return res.json({ success: true, message: "Withdrawal rejected." });
  }

  const outcome = await adminService.approve(id, { penalty_amount, note }, req.user);
  const parts = ["Withdrawal approved."];
  if (outcome.pending_payments > 0) {
    parts.push(`${outcome.pending_payments} payment(s) from this member are still waiting for verification. Verify them on the Contributions page; the refund updates automatically.`);
  }
  parts.push(
    outcome.refund_created
      ? `A refund of ₦${Number(outcome.refund_amount).toLocaleString("en-NG")} is now under Refunds > To Pay.`
      : Number(outcome.refund_amount) > 0
        ? "The refund for this withdrawal already exists under Refunds."
        : "No refund exists yet because the member has no confirmed payments. If they have unverified payments, verifying them will create the refund."
  );
  res.json({ success: true, message: parts.join(" "), data: outcome });
}));
router.patch("/:id/extend", authorize("admin", "super_admin"), extendReplacementDeadline);
router.post(
  "/:id/replacement/join",
  authorize("member", "group_leader"),
  blockDuringResolution,
  joinAsReplacement
);

export default router;