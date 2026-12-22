import { z } from "zod";

export const requestWithdrawalSchema = z.object({
  membership_id: z.coerce.number().int().positive(),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const withdrawalIdSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const withdrawalQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z
    .enum([
      "requested",
      "rejected",
      "awaiting_replacement",
      "completed",
      "cancelled",
    ])
    .optional(),
});

export const withdrawalDecisionSchema = z.object({
  decision_note: z.string().trim().max(500).optional().nullable(),
});

export const replacementJoinSchema = z.object({
  terms_accepted: z.literal(true, {
    error: "You must accept the group terms to join as a replacement.",
  }),
  terms_version: z.coerce.number().int().positive().optional(),
});

export const extendReplacementSchema = z.object({
  extension_days: z.coerce.number().int().min(1).max(30),
  extension_note: z.string().trim().max(500).optional().nullable(),
});
