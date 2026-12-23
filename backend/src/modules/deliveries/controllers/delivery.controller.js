import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";

import {
  deliveryIdSchema,
  chooseDeliveryMethodSchema,
  recordGoodsReceivedSchema,
  deliveryAdjustmentSchema,
  memberRefundParamsSchema,
  recordMemberRefundSchema,
  updateDeliveryFeeSchema,
  assignDeliveryAgentSchema,
  deliveryQuerySchema,
  deliveryStatusSchema,
} from "../validators/delivery.validator.js";

import * as deliveryService from "../services/delivery.service.js";

function validate(schema, data) {
  const result = schema.safeParse(data);

  if (!result.success) {
    throw new ApiError(400, result.error.issues[0].message);
  }

  return result.data;
}

export const getMyDeliveries = asyncHandler(async (req, res) => {
  const deliveries = await deliveryService.getMyDeliveries(req.user);

  res.json({
    success: true,
    message: "Your deliveries retrieved successfully.",
    data: { deliveries },
  });
});

export const getAssignedDeliveries = asyncHandler(async (req, res) => {
  const deliveries = await deliveryService.getAssignedDeliveries(req.user.id);

  res.json({
    success: true,
    message: "Assigned deliveries retrieved successfully.",
    data: { deliveries },
  });
});

export const getDeliveries = asyncHandler(async (req, res) => {
  const { fee, issues, ...rest } = req.query;
  // The validator predates this status, so it is applied after validation.
  const openIssues = rest.status === "issue_reported";
  if (openIssues) delete rest.status;

  const query = validate(deliveryQuerySchema, rest);
  if (openIssues) query.status = "issue_reported";

  const result = await deliveryService.listDeliveries(query, fee, issues);

  res.json({
    success: true,
    message: "Deliveries retrieved successfully.",
    data: result,
  });
});

export const getDelivery = asyncHandler(async (req, res) => {
  const { id } = validate(deliveryIdSchema, req.params);
  const delivery = await deliveryService.getDeliveryById(id, req.user);

  res.json({
    success: true,
    message: "Delivery retrieved successfully.",
    data: { delivery },
  });
});

export const chooseDeliveryMethod = asyncHandler(async (req, res) => {
  const { id } = validate(deliveryIdSchema, req.params);
  const data = validate(chooseDeliveryMethodSchema, req.body);

  const delivery = await deliveryService.chooseDeliveryMethod(
    id,
    data,
    req.user
  );

  res.json({
    success: true,
    message: "Delivery preference saved successfully.",
    data: { delivery },
  });
});

export const recordGoodsReceived = asyncHandler(async (req, res) => {
  const { id } = validate(deliveryIdSchema, req.params);
  const data = validate(recordGoodsReceivedSchema, req.body);

  const delivery = await deliveryService.recordGoodsReceived(id, data);

  res.json({
    success: true,
    message: "Received goods recorded successfully.",
    data: { delivery },
  });
});

export const recordDeliveryAdjustment = asyncHandler(async (req, res) => {
  const { id } = validate(deliveryIdSchema, req.params);
  const data = validate(deliveryAdjustmentSchema, req.body);

  const result = await deliveryService.recordDeliveryAdjustment(
    id,
    data,
    req.user
  );

  res.json({
    success: true,
    message: "Supplier adjustment recorded successfully.",
    data: result,
  });
});

export const recordMemberRefund = asyncHandler(async (req, res) => {
  const { id, adjustmentId } = validate(
    memberRefundParamsSchema,
    req.params
  );

  const data = validate(recordMemberRefundSchema, req.body);

  const result = await deliveryService.recordMemberRefund(
    id,
    adjustmentId,
    data,
    req.user
  );

  res.json({
    success: true,
    message: "Member refund recorded successfully.",
    data: result,
  });
});

export const updateDeliveryFee = asyncHandler(async (req, res) => {
  const { id } = validate(deliveryIdSchema, req.params);
  const { delivery_fee } = validate(updateDeliveryFeeSchema, req.body);

  const delivery = await deliveryService.updateDeliveryFee(id, delivery_fee);

  res.json({
    success: true,
    message: "Delivery fee updated successfully.",
    data: { delivery },
  });
});

export const confirmDeliveryFee = asyncHandler(async (req, res) => {
  const { id } = validate(deliveryIdSchema, req.params);
  const delivery = await deliveryService.confirmDeliveryFee(id, req.user);

  res.json({
    success: true,
    message: "Delivery fee payment confirmed.",
    data: { delivery },
  });
});

export const assignDeliveryAgent = asyncHandler(async (req, res) => {
  const { id } = validate(deliveryIdSchema, req.params);
  const { agent_id } = validate(assignDeliveryAgentSchema, req.body);

  const delivery = await deliveryService.assignDeliveryAgent(id, agent_id);

  res.json({
    success: true,
    message: "Delivery agent assigned successfully.",
    data: { delivery },
  });
});

export const updateDeliveryStatus = asyncHandler(async (req, res) => {
  const { id } = validate(deliveryIdSchema, req.params);
  const { status } = validate(deliveryStatusSchema, req.body);

  const delivery = await deliveryService.updateDeliveryStatus(
    id,
    status,
    req.user
  );

  res.json({
    success: true,
    message: "Delivery status updated successfully.",
    data: { delivery },
  });
});
