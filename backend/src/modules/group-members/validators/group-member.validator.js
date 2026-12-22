import { z } from "zod";

export const joinGroupSchema = z.object({
  quantity: z.coerce.number().int().positive(),
  terms_accepted: z.literal(true, {
    error: "You must accept the group terms before joining.",
  }),
  // The version the member saw; refused if the terms changed since.
  terms_version: z.coerce.number().int().positive().optional(),
});

export const groupIdSchema = z.object({
  groupId: z.coerce.number().int().positive(),
});
