import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";

import {
  createPurchasingGroupSchema,
  purchasingGroupQuerySchema,
  purchasingGroupIdSchema,
} from "../validators/purchasing-group.validator.js";

import * as groupService from "../services/purchasing-group.service.js";

function validate(schema, data) {
  const result = schema.safeParse(data);

  if (!result.success) {
    throw new ApiError(400, result.error.issues[0].message);
  }

  return result.data;
}

export const createPurchasingGroup = asyncHandler(async (req, res) => {
  const data = validate(createPurchasingGroupSchema, req.body);

  const group = await groupService.createPurchasingGroup(
    data,
    req.user
  );

  res.status(201).json({
    success: true,
    message: "Purchasing group created successfully.",
    data: { group },
  });
});

export const getPurchasingGroups = asyncHandler(async (req, res) => {
  const query = validate(purchasingGroupQuerySchema, req.query);

  const result = await groupService.listPurchasingGroups(
    query,
    req.user
  );

  res.json({
    success: true,
    message: "Purchasing groups retrieved successfully.",
    data: result,
  });
});

export const getPurchasingGroup = asyncHandler(async (req, res) => {
  const { id } = validate(purchasingGroupIdSchema, req.params);

  const group = await groupService.getPurchasingGroup(id);

  res.json({
    success: true,
    message: "Purchasing group retrieved successfully.",
    data: { group },
  });
});

export const cancelPurchasingGroup = asyncHandler(async (req, res) => {
  const { id } = validate(purchasingGroupIdSchema, req.params);

  const reason =
    typeof req.body?.reason === "string"
      ? req.body.reason.trim()
      : "";

  if (reason.length < 5 || reason.length > 500) {
    throw new ApiError(
      400,
      "Cancellation reason must be between 5 and 500 characters."
    );
  }

  const result = await groupService.cancelPurchasingGroup(
    id,
    reason,
    req.user
  );

  res.json({
    success: true,
    message: "Purchasing group cancelled successfully.",
    data: result,
  });
});