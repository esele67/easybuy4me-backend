import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";

import {
  createProductSchema,
  updateProductSchema,
  productStatusSchema,
  productQuerySchema,
  productIdSchema,
} from "../validators/product.validator.js";

import * as productService from "../services/product.service.js";

function validate(schema, data) {
  const result = schema.safeParse(data);

  if (!result.success) {
    throw new ApiError(400, result.error.issues[0].message);
  }

  return result.data;
}

export const createProduct = asyncHandler(async (req, res) => {
  const data = validate(createProductSchema, req.body);
  const product = await productService.createProduct(data);

  res.status(201).json({
    success: true,
    message: "Product created successfully.",
    data: { product },
  });
});

export const getProducts = asyncHandler(async (req, res) => {
  const query = validate(productQuerySchema, req.query);

  const result = await productService.listProducts(query, req.user);

  res.json({
    success: true,
    message: "Products retrieved successfully.",
    data: result,
  });
});

export const getProduct = asyncHandler(async (req, res) => {
  const { id } = validate(productIdSchema, req.params);

  const product = await productService.getProduct(id, req.user);

  res.json({
    success: true,
    message: "Product retrieved successfully.",
    data: { product },
  });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const { id } = validate(productIdSchema, req.params);
  const data = validate(updateProductSchema, req.body);

  const product = await productService.updateProduct(id, data);

  res.json({
    success: true,
    message: "Product updated successfully.",
    data: { product },
  });
});

export const updateProductStatus = asyncHandler(async (req, res) => {
  const { id } = validate(productIdSchema, req.params);
  const { status } = validate(productStatusSchema, req.body);

  const product = await productService.updateProductStatus(id, status);

  res.json({
    success: true,
    message: `Product ${status === "active" ? "activated" : "deactivated"} successfully.`,
    data: { product },
  });
});