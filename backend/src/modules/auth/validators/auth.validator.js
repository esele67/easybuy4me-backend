import { z } from "zod";

// One password rule for registration, reset, change and set-password.
export const newPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters");

export const registerSchema = z.object({
  full_name: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(190),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  password: newPasswordSchema,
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

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().max(190),
});

const resetTokenField = z
  .string()
  .trim()
  .regex(
    /^[A-Za-z0-9_-]{43}$/,
    "This link is invalid or has expired. Please request a new one."
  );

export const resetTokenSchema = z.object({
  token: resetTokenField,
});

export const resetPasswordSchema = z.object({
  token: resetTokenField,
  password: newPasswordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z
    .string()
    .min(1, "Current password is required")
    .max(128),
  newPassword: newPasswordSchema,
});