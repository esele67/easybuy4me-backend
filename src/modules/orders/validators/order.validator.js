
import { z } from "zod";

const amountSchema = z.union([
  z.number().positive(),
  z.string()
    .regex(/^\d{1,12}(\.\d{1,2})?$/)
    .refine((value) => Number(value) > 0, "Amount must be greater than zero."),
]);

const dateSchema = z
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
  }, "Enter a valid date.");

export const createOrderSchema = z.object({
  supplier_name: z.string().trim().min(2).max(190),
  supplier_contact: z.string().trim().max(190).optional().nullable(),
  actual_total_cost: amountSchema,
  pickup_location: z.string().trim().min(3).max(300),
  reference: z.string().trim().max(30).optional().nullable(),
  expected_delivery_date: dateSchema.optional().nullable(),
  choice_deadline: z.string().datetime().optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const orderIdSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const groupIdSchema = z.object({
  groupId: z.coerce.number().int().positive(),
});

export const orderQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.enum([
    "placed",
    "processing",
    "shipped",
    "received",
    "completed",
    "cancelled",
  ]).optional(),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    "processing",
    "shipped",
    "received",
    "completed",
    "cancelled",
  ]),
});
