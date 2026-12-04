
import { Router } from "express";

import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";

import {
  previewReconciliation,
  finalizeReconciliation,
  getReconciliationHistory,
} from "../controllers/reconciliation.controller.js";

const router = Router();

router.use(authenticate);
router.use(authorize("admin", "super_admin"));

router.get(
  "/orders/:orderId/preview",
  previewReconciliation
);

router.post(
  "/orders/:orderId/finalize",
  finalizeReconciliation
);

router.get(
  "/orders/:orderId/history",
  getReconciliationHistory
);

export default router;
