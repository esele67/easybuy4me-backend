
import * as authService from "../services/auth.service.js";
import {
  registerSchema,
  loginSchema,
  refreshSchema,
  googleAuthSchema,
  updatePhoneSchema,
} from "../validators/auth.validator.js";

import ApiError from "../../../utils/ApiError.js";

export async function register(req, res) {
  const parsed = registerSchema.safeParse(req.body);

  if (!parsed.success) {
    throw new ApiError(400, parsed.error.issues[0].message);
  }

  const result = await authService.register(parsed.data);

  res.status(201).json({
    success: true,
    message: "Account created successfully",
    data: result,
  });
}

export async function login(req, res) {
  const parsed = loginSchema.safeParse(req.body);

  if (!parsed.success) {
    throw new ApiError(400, parsed.error.issues[0].message);
  }

  const result = await authService.login(parsed.data);

  res.status(200).json({
    success: true,
    message: "Login successful",
    data: result,
  });
}

export async function googleAuth(req, res) {
  const parsed = googleAuthSchema.safeParse(req.body);

  if (!parsed.success) {
    throw new ApiError(400, "A valid Google credential is required");
  }

  const result = await authService.googleAuth(parsed.data);

  res.status(200).json({
    success: true,
    message: "Google sign-in successful",
    data: result,
  });
}

export async function refresh(req, res) {
  const parsed = refreshSchema.safeParse(req.body);

  if (!parsed.success) {
    throw new ApiError(400, "A valid refresh token is required");
  }

  const result = await authService.refresh(parsed.data.refreshToken);

  res.status(200).json({
    success: true,
    message: "Token refreshed successfully",
    data: result,
  });
}

export async function logout(req, res) {
  res.status(200).json({
    success: true,
    message: "Logged out successfully. Please discard your tokens.",
  });
}

export async function me(req, res) {
  const user = await authService.getProfile(req.user.id);

  res.status(200).json({
    success: true,
    data: { user },
  });
}

export async function updateMyPhone(req, res) {
  const parsed = updatePhoneSchema.safeParse(req.body);

  if (!parsed.success) {
    throw new ApiError(400, parsed.error.issues[0].message);
  }

  const user = await authService.updateMyPhone(
    req.user.id,
    parsed.data.phone
  );

  res.status(200).json({
    success: true,
    message: "Phone number updated successfully",
    data: { user },
  });
}
