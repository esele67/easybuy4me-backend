import { Router } from "express";
import rateLimit from "express-rate-limit";
import * as authController from "../controllers/auth.controller.js";
import authenticate from "../../../middlewares/authenticate.js";
import asyncHandler from "../../../utils/asyncHandler.js";

const router = Router();

const limiter = (limit, message, keyGenerator) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    ...(keyGenerator ? { keyGenerator } : {}),
    message: { success: false, message },
  });

const authLimiter = limiter(
  10,
  "Too many authentication attempts. Please try again later."
);

const googleLimiter = limiter(
  20,
  "Too many Google sign-in attempts. Please try again later."
);

const forgotLimiter = limiter(
  5,
  "Too many password reset requests. Please try again later."
);

const resetValidateLimiter = limiter(
  30,
  "Too many attempts. Please try again later."
);

const resetLimiter = limiter(
  10,
  "Too many password reset attempts. Please try again later."
);

// Authenticated routes are limited per account (authenticate runs first).
const perUser = (req) => `user:${req.user.id}`;

const changePasswordLimiter = limiter(
  10,
  "Too many password change attempts. Please try again later.",
  perUser
);

const passwordSetupLimiter = limiter(
  5,
  "Too many requests. Please try again later.",
  perUser
);

const profileLimiter = limiter(
  30,
  "Too many profile updates. Please try again later.",
  perUser
);

router.post("/register", authLimiter, asyncHandler(authController.register));
router.post("/login", authLimiter, asyncHandler(authController.login));
router.post("/google", googleLimiter, asyncHandler(authController.googleAuth));
router.post("/refresh", authLimiter, asyncHandler(authController.refresh));
router.post("/logout", asyncHandler(authController.logout));

router.post(
  "/forgot-password",
  forgotLimiter,
  asyncHandler(authController.forgotPassword)
);
router.post(
  "/reset-password/validate",
  resetValidateLimiter,
  asyncHandler(authController.validateResetToken)
);
router.post(
  "/reset-password",
  resetLimiter,
  asyncHandler(authController.resetPassword)
);

router.get("/me", authenticate, asyncHandler(authController.me));

// Stage 3: account profile
router.get(
  "/me/profile",
  authenticate,
  asyncHandler(authController.getMyProfile)
);

router.patch(
  "/me/profile",
  authenticate,
  profileLimiter,
  asyncHandler(authController.updateMyProfile)
);

// Used by onboarding. Same rules as the profile update.
router.patch(
  "/me/phone",
  authenticate,
  profileLimiter,
  asyncHandler(authController.updateMyPhone)
);

router.post(
  "/change-password",
  authenticate,
  changePasswordLimiter,
  asyncHandler(authController.changePassword)
);

router.post(
  "/password/setup-request",
  authenticate,
  passwordSetupLimiter,
  asyncHandler(authController.requestPasswordSetup)
);

export default router;