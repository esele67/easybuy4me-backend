import { z } from "zod";
import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";
import * as refundService from "../services/refund.service.js";

const idSchema = z.coerce.number().int().positive();

const confirmSchema = z.object({
  method: z.enum(["bank_transfer", "cash", "pos", "other"]),
  reference: z.string().trim().max(80).optional().nullable(),
  payment_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the date format YYYY-MM-DD.")
    .refine((value) => !Number.isNaN(Date.parse(value)), "Enter a valid payment date.")
    .optional()
    .nullable(),
}).refine((data) => !["bank_transfer", "pos"].includes(data.method) || data.reference, {
  message: "Enter the payment reference for this refund.",
});

const bankRequestSchema = z.object({
  type: z.enum(["missing", "correction"]),
});

export const getPendingRefunds = asyncHandler(async (req, res) => {
  const refunds = await refundService.listPendingRefunds(req.user, req.query.status);
  res.json({ success: true, message: "Pending refunds retrieved.", data: { refunds } });
});

export const getRefund = asyncHandler(async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) throw new ApiError(400, "Enter a valid refund.");
  const refund = await refundService.getRefund(id.data);
  res.json({ success: true, message: "Refund retrieved.", data: { refund } });
});

export const confirmRefund = asyncHandler(async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  const body = confirmSchema.safeParse(req.body);
  if (!id.success) throw new ApiError(400, "Enter valid refund details.");
  if (!body.success) throw new ApiError(400, body.error.issues[0].message);

  const refund = await refundService.confirmRefund(id.data, body.data, req.user);
  res.json({ success: true, message: "Refund confirmed.", data: { refund } });
});

export const requestBankDetails = asyncHandler(async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  const body = bankRequestSchema.safeParse(req.body);
  if (!id.success || !body.success) throw new ApiError(400, "Enter valid request details.");

  const { sent } = await refundService.requestBankDetails(id.data, body.data.type);
  res.json({
    success: true,
    message: sent
      ? "The member has been notified."
      : "The member was already notified and has not changed their details since.",
    data: { sent },
  });
});

export const getOutstandingBalances = asyncHandler(async (req, res) => {
  const balances = await refundService.listOutstandingBalances();
  res.json({ success: true, message: "Outstanding balances retrieved.", data: { balances } });
});

export const createOutstandingRefund = asyncHandler(async (req, res) => {
  const id = idSchema.safeParse(req.params.withdrawalId);
  if (!id.success) throw new ApiError(400, "Enter a valid withdrawal.");
  const refund = await refundService.createOutstandingRefund(id.data, req.user);
  res.status(201).json({
    success: true,
    message: "A refund for the outstanding balance was added to To Pay.",
    data: { refund },
  });
});
