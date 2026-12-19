
import { Router } from "express";
import rateLimit from "express-rate-limit";
import * as authController from "../controllers/auth.controller.js";
import authenticate from "../../../middlewares/authenticate.js";
import asyncHandler from "../../../utils/asyncHandler.js";

const router = Router();

const authLimiter = rateLimit({
  // Keep your existing authLimiter configuration here.
});

const googleLimiter = rateLimit({
  // Keep your existing googleLimiter configuration here.
});

router.post("/register", authLimiter, asyncHandler(authController.register));
router.post("/login", authLimiter, asyncHandler(authController.login));
router.post("/google", googleLimiter, asyncHandler(authController.googleAuth));
router.post("/refresh", authLimiter, asyncHandler(authController.refresh));
router.post("/logout", asyncHandler(authController.logout));

router.get("/me", authenticate, asyncHandler(authController.me));

router.patch(
  "/me/phone",
  authenticate,
  asyncHandler(authController.updateMyPhone)
);

export default router;
