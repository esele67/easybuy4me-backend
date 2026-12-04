import { z } from "zod";

const amountSchema = z.union([
  z.number().positive(),
  z.string().regex(/^\d{1,12}(\.\d{1,2})?$/),
]);

const paymentDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, "Enter a valid payment date.");


export const submitContributionSchema = z.object({
  amount: amountSchema,
  method: z.enum(["bank_transfer", "cash", "pos", "other"]),
  reference: z.string().trim().max(80).optional().nullable(),
  idempotency_key: z.string().trim().min(1).max(64).optional().nullable(),
 payment_date: paymentDateSchema,
  notes: z.string().trim().max(500).optional().nullable(),
});

export const contributionIdSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const contributionQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.enum(["pending", "confirmed", "rejected"]).optional(),
});

export const rejectContributionSchema = z.object({
  rejection_reason: z.string().trim().min(3).max(300),
});