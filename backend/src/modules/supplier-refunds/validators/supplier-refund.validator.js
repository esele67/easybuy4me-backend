import { z } from "zod";

const positiveId = z.coerce.number().int().positive();

const moneySchema = z.union([
  z.number().positive(),
  z.string().regex(/^\d{1,12}(\.\d{1,2})?$/),
]);

export const supplierRefundOrderIdSchema = z.object({
  orderId: positiveId,
});

export const recordSupplierRefundSchema = z.object({
  delivery_adjustment_id: positiveId.optional().nullable(),
  amount: moneySchema,
  method: z.enum(["bank_transfer", "cash", "pos", "other"]),
  reference: z.string().trim().max(100).optional().nullable(),
  received_at: z.string().regex(
    /^\d{4}-\d{2}-\d{2}$/,
    "Enter the received date in YYYY-MM-DD format."
  ),
  notes: z.string().trim().max(500).optional().nullable(),
});