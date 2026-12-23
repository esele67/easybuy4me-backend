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
import { resolveDeliveryIssue } from "../services/delivery.service.js";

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

// Keeps plain text only: no markup or control characters.
const cleanText = (value, label) => {
  const text = String(typeof value === "string" ? value : "")
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "")
    .trim();

  if (text.length < 5 || text.length > 500) {
    throw new ApiError(400, `${label} must be between 5 and 500 characters.`);
  }
  return text;
};

// The customer's answer once goods are dispatched or ready.
router.post(
  "/:id/receipt",
  authorize("member", "group_leader"),
  blockOldOrders,
  asyncHandler(async (req, res) => {
    const { id } = parse(deliveryIdSchema, req.params);
    const delivery = await memberDeliveries.confirmReceipt(id, req.user.id);
    res.json({ success: true, message: "Thank you. Delivery completed.", data: { delivery } });
  })
);
router.post(
  "/:id/issue",
  authorize("member", "group_leader"),
  blockOldOrders,
  asyncHandler(async (req, res) => {
    const { id } = parse(deliveryIdSchema, req.params);
    const description = cleanText(req.body?.description, "The description");
    const delivery = await memberDeliveries.reportIssue(id, description, req.user.id);
    res.json({ success: true, message: "Your report has been sent.", data: { delivery } });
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
router.patch(
  "/:id/issue/resolve",
  adminOnly,
  blockOldOrders,
  asyncHandler(async (req, res) => {
    const { id } = parse(deliveryIdSchema, req.params);
    const { outcome } = req.body || {};
    if (!["retry", "completed"].includes(outcome)) {
      throw new ApiError(400, "Choose how the issue was resolved.");
    }
    const note = cleanText(req.body?.note, "The resolution note");
    const delivery = await resolveDeliveryIssue(id, { outcome, note }, req.user);
    res.json({ success: true, message: "Issue resolved.", data: { delivery } });
  })
);

// Admins and assigned delivery agents can update eligible statuses.
router.patch(
  "/:id/status",
  authorize("admin", "super_admin", "delivery_agent"),
  blockOldOrders,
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
