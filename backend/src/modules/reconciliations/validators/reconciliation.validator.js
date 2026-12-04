
import { z } from "zod";

export const reconciliationOrderIdSchema = z.object({
  orderId: z.coerce.number().int().positive(),
});

export const finalizeReconciliationSchema = z.object({
  notes: z.string().trim().max(1000).nullable().optional(),
});
