import Decimal from "decimal.js";
import { Product } from "../../../models/index.js";
import { AppSetting } from "../../../models/phase3.js";
import { ProductGroupPrice } from "../../../models/groupLeader.js";
import ApiError from "../../../utils/ApiError.js";
import { DEFAULT_RULES } from "./calculations.js";

const SETTING = "group_rules";

export async function getRules(transaction) {
  const setting = await AppSetting.findOne({ where: { name: SETTING }, transaction });
  return { ...DEFAULT_RULES, ...(setting ? JSON.parse(setting.value) : {}) };
}

export async function saveRules(changes) {
  const rules = { ...(await getRules()), ...changes };
  for (const [min, max] of [
    ["min_target_quantity", "max_target_quantity"],
    ["min_replacement_days", "max_replacement_days"],
  ]) {
    if (rules[min] !== null && rules[max] !== null && rules[min] > rules[max]) {
      throw new ApiError(400, `${min} cannot be more than ${max}.`);
    }
  }

  const value = JSON.stringify(rules);
  if (value.length > 500) throw new ApiError(400, "Use fewer penalty options.");

  const [setting] = await AppSetting.findOrCreate({ where: { name: SETTING }, defaults: { value } });
  await setting.update({ value });
  return rules;
}

export async function findGroupPrice(productId, transaction) {
  const row = await ProductGroupPrice.findOne({ where: { product_id: productId }, transaction });
  return row ? row.price : null;
}

// Active products with the admin's group price (null when none is set yet).
export async function listProductsWithPrices() {
  const [products, prices] = await Promise.all([
    Product.findAll({ where: { status: "active" }, order: [["name", "ASC"]] }),
    ProductGroupPrice.findAll(),
  ]);
  const byProduct = new Map(prices.map((p) => [Number(p.product_id), p.price]));
  return products.map((p) => ({ ...p.toJSON(), group_price: byProduct.get(Number(p.id)) ?? null }));
}

export async function setGroupPrice(productId, price, admin) {
  const product = await Product.findByPk(productId);
  if (!product) throw new ApiError(404, "Product not found.");
  if (new Decimal(price).gte(product.regular_price)) {
    throw new ApiError(400, "The group price must be lower than the regular price.");
  }
  const value = new Decimal(price).toFixed(2);
  const [row] = await ProductGroupPrice.findOrCreate({
    where: { product_id: product.id },
    defaults: { price: value, set_by: admin.id },
  });
  await row.update({ price: value, set_by: admin.id });
  return row;
}
