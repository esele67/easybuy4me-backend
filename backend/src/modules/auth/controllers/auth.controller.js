import * as authService from "../services/auth.service.js";
import {
  registerSchema,
  loginSchema,
  refreshSchema,
  googleAuthSchema,
  updatePhoneSchema,
  updateProfileSchema,
  forgotPasswordSchema,
  resetTokenSchema,
  resetPasswordSchema,
  changePasswordSchema,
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

// Profile, security summary and masked bank summary for the signed-in user.
export async function getMyProfile(req, res) {
  const data = await authService.getMyProfile(req.user.id);

  res.status(200).json({
    success: true,
    data,
  });
}

// Only full_name and phone can be changed here. Any other key is rejected, so
// role, status, email, password and Google fields can never be sent through.
export async function updateMyProfile(req, res) {
  const parsed = updateProfileSchema.safeParse(req.body);

  if (!parsed.success) {
    const protectedFieldSent = parsed.error.issues.some(
      (issue) => issue.code === "unrecognized_keys"
    );

    throw new ApiError(
      400,
      protectedFieldSent
        ? "Only your full name and phone number can be changed here"
        : parsed.error.issues[0].message
    );
  }

  const user = await authService.updateMyProfile(req.user.id, parsed.data);

  res.status(200).json({
    success: true,
    message: "Profile updated successfully",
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

// The response is identical for every valid email address.
export async function forgotPassword(req, res) {
  const parsed = forgotPasswordSchema.safeParse(req.body);

  if (!parsed.success) {
    throw new ApiError(400, "Enter a valid email address");
  }

  await authService.forgotPassword(parsed.data);

  res.status(200).json({
    success: true,
    message:
      "If an account exists for that email, we've sent instructions to it. Check your inbox and spam folder.",
  });
}

export async function validateResetToken(req, res) {
  const parsed = resetTokenSchema.safeParse(req.body);

  if (!parsed.success) {
    throw new ApiError(400, parsed.error.issues[0].message);
  }

  const data = await authService.validateResetToken(parsed.data);

  res.status(200).json({
    success: true,
    data,
  });
}

export async function resetPassword(req, res) {
  const parsed = resetPasswordSchema.safeParse(req.body);

  if (!parsed.success) {
    throw new ApiError(400, parsed.error.issues[0].message);
  }

  await authService.resetPassword(parsed.data);

  res.status(200).json({
    success: true,
    message: "Password updated successfully. Please sign in.",
  });
}

export async function changePassword(req, res) {
  const parsed = changePasswordSchema.safeParse(req.body);

  if (!parsed.success) {
    throw new ApiError(400, parsed.error.issues[0].message);
  }

  const result = await authService.changePassword(req.user.id, parsed.data);

  res.status(200).json({
    success: true,
    message: "Password changed successfully",
    data: result,
  });
}

export async function requestPasswordSetup(req, res) {
  await authService.requestPasswordSetup(req.user.id);

  res.status(200).json({
    success: true,
    message: "We've sent a verification link to your email.",
  });
}