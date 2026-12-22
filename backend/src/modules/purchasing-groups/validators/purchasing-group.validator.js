import { z } from "zod";

const priceSchema = z.union([
  z.number().positive(),
  z.string().regex(/^\d{1,12}(\.\d{1,2})?$/),
]);

const dateSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format.")
  .optional()
  .nullable();

const lagosToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

export const createPurchasingGroupSchema = z.object({
  name: z.string().trim().min(2).max(190),
  description: z.string().trim().optional().nullable(),

  product_id: z.coerce.number().int().positive(),

  // Ignored when the admin has set a group price for the product.
  bulk_price: priceSchema.optional(),
  penalty_amount: z.coerce.number().min(0).default(0),
  terms_text: z.string().trim().max(5000).optional().nullable(),
  target_quantity: z.coerce.number().int().positive(),

  max_units_per_member: z.coerce.number()
    .int().positive().default(1),

  contribution_mode: z.enum([
    "flexible",
    "scheduled",
    "suggested",
  ]).default("flexible"),

  installment_amount: priceSchema.optional().nullable(),

  installment_frequency: z.enum([
    "weekly",
    "biweekly",
    "monthly",
  ]).optional().nullable(),

  schedule_start_date: dateSchema,
  payment_deadline: z.iso
    .date("A payment deadline is required.")
    .refine((value) => value >= lagosToday(), "The payment deadline cannot be in the past."),
  withdrawal_cutoff_date: dateSchema,
  expected_delivery_date: dateSchema,

  withdrawals_allowed: z.boolean().default(true),

  replacement_period_days: z.coerce.number()
    .int().min(0).max(365).default(0),
}).superRefine((data, ctx) => {
  if (data.max_units_per_member > data.target_quantity) {
    ctx.addIssue({
      code: "custom",
      path: ["max_units_per_member"],
      message: "Maximum units per member cannot exceed target quantity.",
    });
  }

  if (data.contribution_mode === "scheduled") {
    if (!data.installment_amount) {
      ctx.addIssue({
        code: "custom",
        path: ["installment_amount"],
        message: "Installment amount is required for scheduled contributions.",
      });
    }

    if (!data.installment_frequency) {
      ctx.addIssue({
        code: "custom",
        path: ["installment_frequency"],
        message: "Installment frequency is required for scheduled contributions.",
      });
    }

    if (!data.schedule_start_date) {
      ctx.addIssue({
        code: "custom",
        path: ["schedule_start_date"],
        message: "Schedule start date is required for scheduled contributions.",
      });
    }
  }

  if (
    data.schedule_start_date &&
    data.payment_deadline &&
    data.schedule_start_date > data.payment_deadline
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["schedule_start_date"],
      message: "Schedule start date cannot be after payment deadline.",
    });
  }

  if (!data.withdrawals_allowed && data.withdrawal_cutoff_date) {
    ctx.addIssue({
      code: "custom",
      path: ["withdrawal_cutoff_date"],
      message: "Withdrawal cutoff must be empty when withdrawals are disabled.",
    });
  }
});

export const purchasingGroupQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  search: z.string().trim().max(190).default(""),
  status: z.enum([
    "open",
    "ordered",
    "completed",
    "cancelled",
  ]).optional(),
  product_id: z.coerce.number().int().positive().optional(),
  approval_status: z.enum(["pending", "approved", "rejected"]).optional(),
});

export const purchasingGroupIdSchema = z.object({
  id: z.coerce.number().int().positive(),
});
