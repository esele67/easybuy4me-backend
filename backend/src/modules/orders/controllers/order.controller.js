
import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";

import {
  createOrderSchema,
  orderIdSchema,
  groupIdSchema,
  orderQuerySchema,
  updateOrderStatusSchema,
} from "../validators/order.validator.js";

import * as orderService from "../services/order.service.js";

function validate(schema, data) {
  const result = schema.safeParse(data);

  if (!result.success) {
    throw new ApiError(400, result.error.issues[0].message);
  }

  return result.data;
}

export const createOrder = asyncHandler(async (req, res) => {
  const { groupId } = validate(groupIdSchema, req.params);
  const data = validate(createOrderSchema, req.body);

  const order = await orderService.createOrder(
    groupId,
    data,
    req.user
  );

  res.status(201).json({
    success: true,
    message: "Supplier order created successfully.",
    data: { order },
  });
});

export const getOrders = asyncHandler(async (req, res) => {
  const query = validate(orderQuerySchema, req.query);

  const result = await orderService.listOrders(query);

  res.json({
    success: true,
    message: "Orders retrieved successfully.",
    data: result,
  });
});

export const getOrder = asyncHandler(async (req, res) => {
  const { id } = validate(orderIdSchema, req.params);

  const order = await orderService.getOrder(id);

  res.json({
    success: true,
    message: "Order retrieved successfully.",
    data: { order },
  });
});

export const updateOrderStatus = asyncHandler(async (req, res) => {
  const { id } = validate(orderIdSchema, req.params);
  const data = validate(updateOrderStatusSchema, req.body);

  const order = await orderService.updateOrderStatus(id, data);

  res.json({
    success: true,
    message: "Order status updated successfully.",
    data: { order },
  });
});
