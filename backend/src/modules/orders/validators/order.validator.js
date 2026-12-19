import { z } from "zod";

const STATUSES = ["placed", "processing", "shipped", "received", "completed", "cancelled"];
const id = z.coerce.number().int().positive();

export const placeOrderSchema = z
  .object({
    method: z.enum(["pickup", "delivery"]),
    delivery_address: z.string().trim().max(400).optional().nullable(),
    recipient_phone: z.string().trim().max(20).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.method !== "delivery") return;
    if (!data.delivery_address || data.delivery_address.length < 5) {
      ctx.addIssue({ code: "custom", message: "Enter your delivery address." });
    }
    if (!/^\+?[\d\s()-]{7,20}$/.test(data.recipient_phone || "")) {
      ctx.addIssue({ code: "custom", message: "Enter a valid recipient phone number." });
    }
  });

export const membershipIdSchema = z.object({ membershipId: id });
export const orderIdSchema = z.object({ id });

export const orderQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.enum(STATUSES).optional(),
});

// Cancelling has its own endpoint because it needs a type and a reason.
export const updateOrderStatusSchema = z.object({
  status: z.enum(["processing", "shipped", "received", "completed"]),
});

export const cancelOrderSchema = z.object({
  type: z.enum(["temporary", "permanent"]),
  reason: z.string().trim().min(5, "Give a reason.").max(400),
});

export const rescheduleSchema = z.object({
  expected_delivery_date: z.iso.date("Choose a valid date."),
});

export const feeRefundSchema = z.object({
  reference: z.string().trim().max(80).optional().nullable(),
});