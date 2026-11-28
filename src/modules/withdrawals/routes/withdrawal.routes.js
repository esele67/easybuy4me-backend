import { Router } from "express";

import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";

import {
  requestWithdrawal,
  getMyWithdrawalRequests,
  getWithdrawalRequests,
  reviewWithdrawal,
  joinAsReplacement,
} from "../controllers/withdrawal.controller.js";

const router = Router();

router.use(authenticate);

router.post("/", authorize("member", "group_leader"), requestWithdrawal);

router.get("/me", getMyWithdrawalRequests);

router.get(
  "/",
  authorize("admin", "super_admin"),
  getWithdrawalRequests
);

router.patch(
  "/:id/review",
  authorize("admin", "super_admin"),
  reviewWithdrawal
);

router.post(
  "/:id/replacement/join",
  authorize("member", "group_leader"),
  joinAsReplacement
);

export default router;