import { Router } from "express";

import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";
import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";
import { Delivery, Order } from "../../../models/index.js";
import {
  deliveryIdSchema,
  chooseDeliveryMethodSchema,
} from "../validators/delivery.validator.js";
import * as memberDeliveries from "../services/member-delivery.service.js";
import * as feePayments from "../services/delivery-fee.service.js";

import {
  getAssignedDeliveries,
  getDeliveries,
  getDelivery,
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

// Deliveries of old group orders are history. Refunds owed can still be recorded.
const blockOldOrders = asyncHandler(async (req, res, next) => {
  const id = Number(req.params.id);
  const delivery = Number.isInteger(id) ? await Delivery.findByPk(id) : null;
  const order = delivery && (await Order.findByPk(delivery.order_id));

  if (order && !order.group_member_id) {
    throw new ApiError(400, "This delivery belongs to an old group order and is read-only.");
  }
  next();
});

// Home delivery cannot be prepared before its fee has been set.
const requireFee = asyncHandler(async (req, res, next) => {
  if (req.body?.status === "ready") {
    const delivery = await Delivery.findByPk(Number(req.params.id) || 0);
    if (delivery?.method === "delivery" && delivery.fee_status === "none") {
      throw new ApiError(400, "Set the delivery fee first.");
    }
  }
  next();
});

const adminOnly = authorize("admin", "super_admin");

const parse = (schema, value) => {
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiError(400, result.error.issues[0].message);
  return result.data;
};

// Member and delivery-agent routes
router.get("/me", asyncHandler(async (req, res) => {
  res.json({ success: true, data: await memberDeliveries.listMyDeliveries(req.user.id) });
}));
router.get("/agent/me", authorize("delivery_agent"), getAssignedDeliveries);
router.patch(
  "/:id/method",
  authorize("member", "group_leader"),
  blockOldOrders,
  asyncHandler(async (req, res) => {
    const { id } = parse(deliveryIdSchema, req.params);
    const data = parse(chooseDeliveryMethodSchema, req.body);
    const delivery = await memberDeliveries.chooseMethod(id, data, req.user.id);
    res.json({ success: true, message: "Delivery preference saved.", data: { delivery } });
  })
);

// Delivery fee: pay, then verify after returning from Paystack.
router.post(
  "/:id/fee/pay",
  authorize("member", "group_leader"),
  blockOldOrders,
  asyncHandler(async (req, res) => {
    const { id } = parse(deliveryIdSchema, req.params);
    const data = await feePayments.initiateDeliveryFeePayment(id, req.user);
    res.json({ success: true, message: "Continue to Paystack to pay.", data });
  })
);
router.get(
  "/fee-payments/:reference",
  authorize("member", "group_leader", "admin", "super_admin"),
  asyncHandler(async (req, res) => {
    const data = await feePayments.getDeliveryFeePaymentStatus(
      String(req.params.reference),
      req.user
    );
    res.json({ success: true, data });
  })
);

// Administrator routes
router.get("/", adminOnly, getDeliveries);
router.patch("/:id/goods-received", adminOnly, blockOldOrders, recordGoodsReceived);
router.post("/:id/adjustments", adminOnly, blockOldOrders, recordDeliveryAdjustment);
router.post("/:id/adjustments/:adjustmentId/member-refunds", adminOnly, recordMemberRefund);
router.patch("/:id/fee", adminOnly, blockOldOrders, updateDeliveryFee);
router.patch("/:id/fee/confirm", adminOnly, blockOldOrders, confirmDeliveryFee);
router.patch("/:id/agent", adminOnly, blockOldOrders, assignDeliveryAgent);

// Admins and assigned delivery agents can update eligible statuses.
router.patch(
  "/:id/status",
  authorize("admin", "super_admin", "delivery_agent"),
  blockOldOrders,
  requireFee,
  updateDeliveryStatus
);

router.get(
  "/:id",
  authorize("member", "group_leader", "admin", "super_admin", "delivery_agent"),
  // Members get the restricted view; staff continue to the full record.
  asyncHandler(async (req, res, next) => {
    if (!["member", "group_leader"].includes(req.user.role)) return next();
    const { id } = parse(deliveryIdSchema, req.params);
    const delivery = await memberDeliveries.getMyDelivery(id, req.user.id);
    res.json({ success: true, data: { delivery } });
  }),
  getDelivery
);

export default router;
