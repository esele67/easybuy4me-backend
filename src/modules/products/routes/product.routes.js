import { Router } from "express";

import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";

import {
  createProduct,
  getProducts,
  getProduct,
  updateProduct,
  updateProductStatus,
} from "../controllers/product.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", getProducts);

router.get("/:id", getProduct);

router.post(
  "/",
  authorize("admin", "super_admin"),
  createProduct
);

router.patch(
  "/:id",
  authorize("admin", "super_admin"),
  updateProduct
);

router.patch(
  "/:id/status",
  authorize("admin", "super_admin"),
  updateProductStatus
);

export default router;