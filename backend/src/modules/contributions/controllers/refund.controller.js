import { z } from "zod";
import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";
import * as refundService from "../services/refund.service.js";

const confirmSchema = z.object({
  method: z.enum(["bank_transfer", "cash", "pos", "other"]),
  reference: z.string().trim().max(80).optional().nullable(),
});

export const getPendingRefunds = asyncHandler(async (req, res) => {
  const refunds = await refundService.listPendingRefunds(req.user, req.query.status);
  res.json({ success: true, message: "Pending refunds retrieved.", data: { refunds } });
});

export const confirmRefund = asyncHandler(async (req, res) => {
  const id = z.coerce.number().int().positive().safeParse(req.params.id);
  const body = confirmSchema.safeParse(req.body);
  if (!id.success || !body.success) throw new ApiError(400, "Enter valid refund details.");

  const refund = await refundService.confirmRefund(id.data, body.data, req.user);
  res.json({ success: true, message: "Refund confirmed.", data: { refund } });
});