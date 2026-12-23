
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

// Roles available when creating users through the admin dashboard.
// Super admins can create admins, but nobody can create another
// super admin through this endpoint.
export const createUserSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required"),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z.string().trim().optional().or(z.literal("")),
  password: z.string(), // password policy is enforced in user.service.js
  role: z.enum([
    "member",
    "group_leader",
    "admin",
    "delivery_agent",
  ]),
});
