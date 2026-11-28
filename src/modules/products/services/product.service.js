import { Op } from "sequelize";
import { Product } from "../../../models/index.js";
import ApiError from "../../../utils/ApiError.js";

const isAdmin = (user) =>
  ["admin", "super_admin"].includes(user?.role);

export async function createProduct(data) {
  return Product.create({
    ...data,
    sku: data.sku || null,
    category: data.category || null,
    image_url: data.image_url || null,
    description: data.description || null,
  });
}

export async function listProducts(query, currentUser) {
  const page = query.page || 1;
  const limit = query.limit || 20;

  const where = {};

  // Ordinary users can only browse active products.
  if (!isAdmin(currentUser)) {
    where.status = "active";
  } else if (query.status) {
    where.status = query.status;
  }

  if (query.search) {
    where[Op.or] = [
      { name: { [Op.like]: `%${query.search}%` } },
      { description: { [Op.like]: `%${query.search}%` } },
      { sku: { [Op.like]: `%${query.search}%` } },
      { category: { [Op.like]: `%${query.search}%` } },
    ];
  }

  if (query.category) {
    where.category = query.category;
  }

  if (query.unit) {
    where.unit = query.unit;
  }

  const { rows, count } = await Product.findAndCountAll({
    where,
    order: [["createdAt", "DESC"]],
    limit,
    offset: (page - 1) * limit,
  });

  return {
    products: rows,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
}

export async function getProduct(productId, currentUser) {
  const product = await Product.findByPk(productId);

  if (!product) {
    throw new ApiError(404, "Product not found.");
  }

  if (product.status !== "active" && !isAdmin(currentUser)) {
    throw new ApiError(404, "Product not found.");
  }

  return product;
}

export async function updateProduct(productId, data) {
  const product = await Product.findByPk(productId);

  if (!product) {
    throw new ApiError(404, "Product not found.");
  }

  await product.update(data);

  return product;
}

export async function updateProductStatus(productId, status) {
  const product = await Product.findByPk(productId);

  if (!product) {
    throw new ApiError(404, "Product not found.");
  }

  await product.update({ status });

  return product;
}