import { z } from "zod";

const amountSchema = z.union([
  z.number().positive(),
  z.string().regex(/^\d{1,12}(\.\d{1,2})?$/),
]);

export const initiatePaystackPaymentSchema = z.object({
  amount: amountSchema,
  idempotency_key: z.string().trim().min(1).max(64).optional().nullable(),
});

export const paystackReferenceSchema = z.object({
  reference: z
    .string()
    .trim()
    .min(5)
    .max(100)
    .regex(/^[A-Za-z0-9._=-]+$/, "Invalid payment reference."),
});

export const contributionIdSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const contributionQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z
    .enum(["pending", "confirmed", "rejected", "failed", "abandoned"])
    .optional(),
});

export const rejectContributionSchema = z.object({
  rejection_reason: z.string().trim().min(3).max(300),
});