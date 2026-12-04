import { Router } from "express";

import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";

import {
  createPurchasingGroup,
  getPurchasingGroups,
  getPurchasingGroup,
  cancelPurchasingGroup,
} from "../controllers/purchasing-group.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", getPurchasingGroups);
router.get("/:id", getPurchasingGroup);
router.post("/", createPurchasingGroup);

router.patch(
  "/:id/cancel",
  authorize("admin", "super_admin"),
  cancelPurchasingGroup
);

export default router;