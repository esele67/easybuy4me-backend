
import { Router } from "express";

import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";

import {
  getFinancialPerformance,
} from "../controllers/dashboard.controller.js";

const router = Router();

router.use(authenticate);
router.use(authorize("super_admin"));

router.get("/financial-performance", getFinancialPerformance);

export default router;