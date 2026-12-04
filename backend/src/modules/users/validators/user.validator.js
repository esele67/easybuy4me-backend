import { z } from "zod";

const roles = [
  "member",
  "group_leader",
  "cooperative_manager",
  "admin",
  "super_admin",
  "delivery_agent",
];

export const updateRoleSchema = z.object({
  role: z.enum(roles),
});

export const updateStatusSchema = z.object({
  status: z.enum(["active", "suspended"]),
});