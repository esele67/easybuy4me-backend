import { z } from "zod";

export const joinGroupSchema = z.object({
  quantity: z.coerce.number().int().positive(),
  terms_accepted: z.literal(true, {
    errorMap: () => ({
      message: "You must accept the group terms before joining.",
    }),
  }),
});

export const groupIdSchema = z.object({
  groupId: z.coerce.number().int().positive(),
});