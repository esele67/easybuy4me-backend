import { z } from "zod";

const units = [
  "piece", "bag", "kg", "litre", "carton",
  "jerrycan", "pack", "set", "bundle", "crate",
];

const priceSchema = z.union([
  z.number().positive(),
  z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, "Enter a valid positive price."),
]);

export const createProductSchema = z.object({
  name: z.string().trim().min(2).max(190),
  description: z.string().trim().optional().nullable(),
  sku: z.string().trim().max(40).optional().nullable(),
  category: z.string().trim().max(100).optional().nullable(),
  image_url: z.string().url().max(500).optional().nullable(),
  unit: z.enum(units),
  regular_price: priceSchema,
});

export const updateProductSchema = createProductSchema.partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

export const productStatusSchema = z.object({
  status: z.enum(["active", "inactive"]),
});

export const productQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  search: z.string().trim().max(190).default(""),
  category: z.string().trim().max(100).optional(),
  unit: z.enum(units).optional(),
  status: z.enum(["active", "inactive"]).optional(),
});

export const productIdSchema = z.object({
  id: z.coerce.number().int().positive(),
});