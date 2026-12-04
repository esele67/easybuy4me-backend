import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";

import {
  supplierRefundOrderIdSchema,
  recordSupplierRefundSchema,
} from "../validators/supplier-refund.validator.js";

import * as supplierRefundService from "../services/supplier-refund.service.js";

function validate(schema, data) {
  const result = schema.safeParse(data);

  if (!result.success) {
    throw new ApiError(400, result.error.issues[0].message);
  }

  return result.data;
}

export const recordSupplierRefund = asyncHandler(async (req, res) => {
  const { orderId } = validate(
    supplierRefundOrderIdSchema,
    req.params
  );

  const data = validate(recordSupplierRefundSchema, req.body);

  const refund = await supplierRefundService.recordSupplierRefund(
    orderId,
    data,
    req.user
  );

  res.status(201).json({
    success: true,
    message: "Supplier refund receipt recorded successfully.",
    data: { refund },
  });
});

export const getSupplierRefunds = asyncHandler(async (req, res) => {
  const { orderId } = validate(
    supplierRefundOrderIdSchema,
    req.params
  );

  const result = await supplierRefundService.listSupplierRefunds(orderId);

  res.json({
    success: true,
    message: "Supplier refund history retrieved successfully.",
    data: result,
  });
});