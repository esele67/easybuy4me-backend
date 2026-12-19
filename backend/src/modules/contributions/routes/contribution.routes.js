import { Router } from "express";
import {
  submitContribution,
  getMyContributions,
  getPendingContributions,
  getApprovedContributions,
  getGroupContributions,
  verifyContribution,
  rejectContribution,
} from "../controllers/contribution.controller.js";
import {
  getPendingRefunds,
  getRefund,
  confirmRefund,
  requestBankDetails,
  getOutstandingBalances,
  createOutstandingRefund,
} from "../controllers/refund.controller.js";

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

router.get("/refunds", authorize("admin", "super_admin"), getPendingRefunds);

// Must stay above "/refunds/:id" so "outstanding" is not read as an id.
router.get(
  "/refunds/outstanding",
  authorize("admin", "super_admin"),
  getOutstandingBalances
);

router.post(
  "/refunds/outstanding/:withdrawalId/create",
  authorize("admin", "super_admin"),
  createOutstandingRefund
);

router.get("/refunds/:id", authorize("admin", "super_admin"), getRefund);

router.post(
  "/refunds/:id/request-bank-details",
  authorize("admin", "super_admin"),
  requestBankDetails
);

router.patch("/refunds/:id/confirm", authorize("admin", "super_admin"), confirmRefund);

router.get(
  "/approved",
  authorize("admin", "super_admin"),
  getApprovedContributions
);

router.get(
  "/groups/:groupId",
  authorize("admin", "super_admin"),
  getGroupContributions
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