import { z } from "zod";
import { getPasswordErrors } from "../../../utils/passwordPolicy.js";

// One password rule for registration, reset, change, set-password and
// admin-created accounts.
export const newPasswordSchema = z
  .string({ error: "Password is required" })
  .superRefine((value, ctx) => {
    const [message] = getPasswordErrors(value);
    if (message) ctx.addIssue({ code: "custom", message });
  });

// Trims, collapses repeated spaces, then validates.
export const fullNameSchema = z
  .string()
  .transform((value) => value.replace(/\s+/g, " ").trim())
  .pipe(
    z
      .string()
      .min(2, "Full name must be at least 2 characters")
      .max(150, "Full name must be at most 150 characters")
      .regex(/\p{L}/u, "Full name must contain letters")
      .refine(
        (value) => !/[<>\u0000-\u001F\u007F]/.test(value),
        "Full name contains invalid characters"
      )
  );

export const registerSchema = z.object({
  full_name: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(190),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  password: newPasswordSchema,
});

// Deliberately unchanged: old passwords must still be accepted here.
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

export const updatePhoneSchema = z.strictObject({
  phone: z.string().trim().min(1, "Phone number is required").max(20),
});

// Only these two fields can ever be changed from the profile screen. Any other
// key (role, status, email, password_hash, google_id ...) is rejected outright.
export const updateProfileSchema = z
  .strictObject({
    full_name: fullNameSchema.optional(),
    phone: z
      .string()
      .trim()
      .min(1, "Phone number is required")
      .max(30, "Phone number is too long")
      .optional(),
  })
  .refine(
    (data) => data.full_name !== undefined || data.phone !== undefined,
    { message: "Nothing to update" }
  );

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