import { z } from "zod";

const phoneSchema = z
  .string()
  .trim()
  .min(7)
  .max(20)
  .regex(/^\+?[\d\s()-]+$/, "Enter a valid phone number.");

const positiveIdSchema = z.coerce.number().int().positive();
const positiveQuantitySchema = z.coerce.number().int().positive();

export const deliveryIdSchema = z.object({
  id: positiveIdSchema,
});

export const chooseDeliveryMethodSchema = z
  .object({
    method: z.enum(["pickup", "delivery"]),
    delivery_address: z.string().trim().max(400).optional().nullable(),
    recipient_phone: phoneSchema.optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.method === "delivery") {
      if (!data.delivery_address || data.delivery_address.length < 5) {
        ctx.addIssue({
          code: "custom",
          path: ["delivery_address"],
          message: "A valid delivery address is required.",
        });
      }

      if (!data.recipient_phone) {
        ctx.addIssue({
          code: "custom",
          path: ["recipient_phone"],
          message: "A recipient phone number is required for delivery.",
        });
      }
    }
  });

export const recordGoodsReceivedSchema = z
  .object({
    quantity_received: z.coerce.number().int().min(0),
    quantity_damaged: z.coerce.number().int().min(0),
  })
  .refine(
    (data) => data.quantity_damaged <= data.quantity_received,
    {
      message: "Damaged quantity cannot exceed the quantity received.",
      path: ["quantity_damaged"],
    }
  );

export const deliveryAdjustmentSchema = z
  .object({
    type: z.enum([
      "replacement_for_damaged",
      "replacement_for_missing",
      "refund_for_damaged",
      "refund_for_missing",
    ]),
    quantity: positiveQuantitySchema,

    // Expected refund from the supplier.
    refund_amount: z.union([
      z.number().nonnegative(),
      z.string().regex(/^\d{1,12}(\.\d{1,2})?$/),
    ]).optional().default(0),

    // Approved refund owed to the member.
    member_refund_amount: z.union([
      z.number().nonnegative(),
      z.string().regex(/^\d{1,12}(\.\d{1,2})?$/),
    ]).optional().default(0),

    supplier_reference: z.string().trim().max(100).optional().nullable(),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    const supplierRefund = Number(data.refund_amount);
    const memberRefund = Number(data.member_refund_amount);

    const isRefund = data.type.startsWith("refund_");

    if (!isRefund && (supplierRefund > 0 || memberRefund > 0)) {
      ctx.addIssue({
        code: "custom",
        path: ["refund_amount"],
        message: "Replacement records must not contain refund amounts.",
      });
    }

    if (
      data.type === "refund_for_damaged" &&
      memberRefund <= 0
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["member_refund_amount"],
        message: "Enter the approved refund amount for the member.",
      });
    }

    if (
      data.type === "refund_for_missing" &&
      memberRefund !== 0
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["member_refund_amount"],
        message: "Missing goods refunds are calculated automatically.",
      });
    }
  });

export const memberRefundParamsSchema = z.object({
  id: positiveIdSchema,
  adjustmentId: positiveIdSchema,
});

export const recordMemberRefundSchema = z.object({
  amount: z.union([
    z.number().positive(),
    z.string().regex(/^\d{1,12}(\.\d{1,2})?$/),
  ]).refine(
    (value) => Number(value) > 0,
    "Refund amount must be greater than zero."
  ),

  method: z.enum(["bank_transfer", "cash", "pos", "other"]),

  reference: z.string().trim().max(80).optional().nullable(),

  payment_date: z.string().regex(
    /^\d{4}-\d{2}-\d{2}$/,
    "Enter the payment date in YYYY-MM-DD format."
  ),

  notes: z.string().trim().max(500).optional().nullable(),
});

export const updateDeliveryFeeSchema = z.object({
  delivery_fee: z.union([
    z.number().min(0),
    z.string().regex(/^\d{1,12}(\.\d{1,2})?$/),
  ]),
});

export const assignDeliveryAgentSchema = z.object({
  agent_id: positiveIdSchema,
});

export const deliveryQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.enum([
    "pending",
    "ready",
    "out_for_delivery",
    "completed",
    "cancelled",
  ]).optional(),
  method: z.enum(["pickup", "delivery"]).optional(),
});

export const confirmDeliveryFeeSchema = z.object({
  reference: z.string().trim().min(2).max(80),
});

export const deliveryStatusSchema = z.object({
  status: z.enum(["ready", "out_for_delivery", "completed"]),
});