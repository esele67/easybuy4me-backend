
import { z } from "zod";

export const registerSchema = z.object({
  full_name: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(190),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  password: z.string().min(8).max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(190),
  password: z.string().min(1).max(128),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

export const googleAuthSchema = z.object({
  credential: z.string().trim().min(20).max(8192),
});

export const updatePhoneSchema = z.object({
  phone: z.string().trim().min(1, "Phone number is required").max(20),
});
