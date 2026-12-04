import { Router } from "express";

import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";

import {
  getMyDeliveries,
  getAssignedDeliveries,
  getDeliveries,
  getDelivery,
  chooseDeliveryMethod,
  recordGoodsReceived,
  recordDeliveryAdjustment,
  recordMemberRefund,
  updateDeliveryFee,
  confirmDeliveryFee,
  assignDeliveryAgent,
  updateDeliveryStatus,
} from "../controllers/delivery.controller.js";

const router = Router();

router.use(authenticate);

// Member and delivery-agent routes
router.get("/me", getMyDeliveries);
router.get(
  "/agent/me",
  authorize("delivery_agent"),
  getAssignedDeliveries
);

router.patch(
  "/:id/method",
  authorize("member", "group_leader"),
  chooseDeliveryMethod
);

// Administrator routes
router.get(
  "/",
  authorize("admin", "super_admin"),
  getDeliveries
);

router.patch(
  "/:id/goods-received",
  authorize("admin", "super_admin"),
  recordGoodsReceived
);

router.post(
  "/:id/adjustments",
  authorize("admin", "super_admin"),
  recordDeliveryAdjustment
);

router.post(
  "/:id/adjustments/:adjustmentId/member-refunds",
  authorize("admin", "super_admin"),
  recordMemberRefund
);

router.patch(
  "/:id/fee",
  authorize("admin", "super_admin"),
  updateDeliveryFee
);

router.patch(
  "/:id/fee/confirm",
  authorize("admin", "super_admin"),
  confirmDeliveryFee
);

router.patch(
  "/:id/agent",
  authorize("admin", "super_admin"),
  assignDeliveryAgent
);

// Admins and assigned delivery agents can update eligible statuses.
router.patch(
  "/:id/status",
  authorize("admin", "super_admin", "delivery_agent"),
  updateDeliveryStatus
);

router.get(
  "/:id",
  authorize("member", "group_leader", "admin", "super_admin", "delivery_agent"),
  getDelivery
);

export default router;