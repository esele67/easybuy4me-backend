import { Router } from "express";

import {
  recordSupplierRefund,
  getSupplierRefunds,
} from "../controllers/supplier-refund.controller.js";

import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";

const router = Router();

router.use(authenticate);
router.use(authorize("admin", "super_admin"));

router.post("/orders/:orderId", recordSupplierRefund);

router.get("/orders/:orderId", getSupplierRefunds);

export default router;