
import { Router } from "express";
import {
  submitContribution,
  getMyContributions,
  getPendingContributions,
  verifyContribution,
  rejectContribution
} from "../controllers/contribution.controller.js";

import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";

const router = Router();

router.use(authenticate);

router.get("/me", getMyContributions);

router.post("/memberships/:membershipId", submitContribution);

router.get(
  "/pending",
  authorize("admin", "super_admin"),
  getPendingContributions
);

router.patch(
  "/:id/verify",
  authorize("admin", "super_admin"),
  verifyContribution
);

router.patch(
  "/:id/reject",
  authorize("admin", "super_admin"),
  rejectContribution
);

export default router;
