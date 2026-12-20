import { Router } from "express";
import {
  submitContribution,
  initiatePaystackPayment,
  getPaystackStatus,
  cancelPaystackPayment,
  getReceipt,
  downloadReceiptPdf,
  getPaystackTransactions,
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

// Closed: always answers with a clear "use Paystack" error.
router.post("/memberships/:membershipId", submitContribution);

router.post("/memberships/:membershipId/paystack", initiatePaystackPayment);

router.get("/paystack/status/:reference", getPaystackStatus);

router.get(
  "/paystack-transactions",
  authorize("admin", "super_admin"),
  getPaystackTransactions
);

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

router.get("/:id/receipt", getReceipt);

router.get("/:id/receipt/pdf", downloadReceiptPdf);

router.post("/:id/cancel-payment", cancelPaystackPayment);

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