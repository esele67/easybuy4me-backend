import { z } from "zod";
import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";
import * as service from "../services/group-admin.service.js";

function validate(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) throw new ApiError(400, result.error.issues[0].message);
  return result.data;
}

const id = z.coerce.number().int().positive();
const money = z.coerce.number().positive();
const date = z.iso.date("Choose a valid date.");

const updateSchema = z.object({
  name: z.string().trim().min(2).max(190).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  product_id: id.optional(),
  regular_price: money.optional(),
  bulk_price: money.optional(),
  target_quantity: id.optional(),
  max_units_per_member: id.optional(),
  payment_deadline: date.optional(),
  expected_delivery_date: date.nullable().optional(),
  withdrawals_allowed: z.boolean().optional(),
  replacement_period_days: z.coerce.number().int().min(0).max(365).optional(),
  penalty_amount: z.coerce.number().min(0).optional(),
  confirm_override: z.boolean().optional(),
});

const extensionSchema = z.object({
  requested_date: date,
  reason: z.string().trim().min(5, "Give a reason.").max(500),
});

const decisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  note: z.string().trim().max(500).nullable().optional(),
});

const send = (res, message, data = {}) => res.json({ success: true, message, data });

export const updateGroup = asyncHandler(async (req, res) => {
  await service.updateGroup(validate(id, req.params.id), validate(updateSchema, req.body), req.user);
  send(res, "Group updated.");
});

export const requestExtension = asyncHandler(async (req, res) => {
  await service.requestExtension(validate(id, req.params.id), validate(extensionSchema, req.body), req.user);
  send(res, "Extension request sent to the admin.");
});

export const getExtensions = asyncHandler(async (req, res) => {
  send(res, "Extension requests retrieved.", { requests: await service.listPendingExtensions() });
});

export const decideExtension = asyncHandler(async (req, res) => {
  await service.decideExtension(validate(id, req.params.requestId), validate(decisionSchema, req.body), req.user);
  send(res, "Decision saved.");
});

export const getPickupLocation = asyncHandler(async (req, res) => {
  send(res, "Pickup location retrieved.", { pickup_location: await service.getPickupLocation() });
});

export const setPickupLocation = asyncHandler(async (req, res) => {
  const value = validate(z.string().trim().min(3).max(300), req.body?.pickup_location);
  await service.setPickupLocation(value);
  send(res, "Pickup location saved.");
});