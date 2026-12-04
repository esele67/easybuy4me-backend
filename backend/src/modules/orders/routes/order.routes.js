
import { Router } from "express";

import {
  createOrder,
  getOrders,
  getOrder,
  updateOrderStatus,
} from "../controllers/order.controller.js";

import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";

const router = Router();

router.use(authenticate);
router.use(authorize("admin", "super_admin"));

router.get("/", getOrders);

router.post("/groups/:groupId", createOrder);

router.get("/:id", getOrder);

router.patch("/:id/status", updateOrderStatus);

export default router;
