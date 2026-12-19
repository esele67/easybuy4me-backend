import { Router } from "express";
import authenticate from "../../../middlewares/authenticate.js";
import asyncHandler from "../../../utils/asyncHandler.js";
import * as service from "../services/notification.service.js";

const router = Router();
router.use(authenticate);

router.get("/", asyncHandler(async (req, res) => {
  res.json({ success: true, data: await service.listNotifications(req.user.id) });
}));

router.patch("/read", asyncHandler(async (req, res) => {
  await service.markAllRead(req.user.id);
  res.json({ success: true, message: "Notifications marked as read." });
}));

export default router;