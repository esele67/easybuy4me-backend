import { Router } from "express";

import {
  placeOrder,
  getOrders,
  getOrder,
  updateOrderStatus,
  getMyOrders,
} from "../controllers/order.controller.js";
import {
  cancelOrderSchema,
  rescheduleSchema,
  feeRefundSchema,
  orderIdSchema,
} from "../validators/order.validator.js";
import * as adminService from "../services/order-admin.service.js";

import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";
import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";

const router = Router();

router.use(authenticate);

// Anyone with their own membership, including group leaders.
router.get("/me", getMyOrders);
router.post("/memberships/:membershipId", placeOrder);

// Admin-only endpoints
router.use(authorize("admin", "super_admin"));

const action = (schema, run, message) =>
  asyncHandler(async (req, res) => {
    const params = orderIdSchema.safeParse(req.params);
    const body = schema.safeParse(req.body || {});
    if (!params.success || !body.success) {
      throw new ApiError(400, (body.error || params.error).issues[0].message);
    }
    await run(params.data.id, body.data, req.user);
    res.json({ success: true, message });
  });

router.get("/", getOrders);
router.get("/:id", getOrder);
router.patch("/:id/status", updateOrderStatus);
router.post("/:id/cancel", action(cancelOrderSchema, adminService.cancelOrder, "Order cancelled."));
router.patch(
  "/:id/schedule",
  action(rescheduleSchema, (id, body) => adminService.reschedule(id, body.expected_delivery_date), "Date updated.")
);
router.patch(
  "/:id/fee-refund",
  action(feeRefundSchema, (id, body) => adminService.markFeeRefunded(id, body.reference), "Fee refund recorded.")
);

export default router;