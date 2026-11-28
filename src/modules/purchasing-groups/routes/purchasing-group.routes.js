
import { Router } from "express";

import authenticate from "../../../middlewares/authenticate.js";

import {
  createPurchasingGroup,
  getPurchasingGroups,
  getPurchasingGroup,
} from "../controllers/purchasing-group.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", getPurchasingGroups);
router.get("/:id", getPurchasingGroup);
router.post("/", createPurchasingGroup);

export default router;
