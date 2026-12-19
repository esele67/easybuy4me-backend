import { Router } from "express";

import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";

import {
  createPurchasingGroup,
  getPurchasingGroups,
  getPurchasingGroup,
  cancelPurchasingGroup,
} from "../controllers/purchasing-group.controller.js";
import {
  getGroupDetails,
  getLedGroups,
} from "../controllers/group-details.controller.js";
import {
  getPendingReviews,
  reviewGroup,
  resubmitGroup,
  enforceDeadline,
  setPaymentDeadline,
} from "../controllers/group-review.controller.js";
import {
  updateGroup,
  requestExtension,
  getExtensions,
  decideExtension,
  getPickupLocation,
  setPickupLocation,
} from "../controllers/group-admin.controller.js";

const router = Router();

router.use(authenticate);

router.get("/", getPurchasingGroups);
router.get("/led", getLedGroups); // must stay above "/:id"
router.get("/reviews", authorize("admin", "super_admin"), getPendingReviews);
router.get("/extensions", authorize("admin", "super_admin"), getExtensions);
router.patch("/extensions/:requestId", authorize("admin", "super_admin"), decideExtension);
router.get("/pickup-location", getPickupLocation);
router.put("/pickup-location", authorize("admin", "super_admin"), setPickupLocation);
router.get("/:id/details", getGroupDetails);
router.post("/:id/extensions", requestExtension); // leader only, checked in the service
router.patch("/:id", authorize("admin", "super_admin"), updateGroup);
router.post("/:id/review", reviewGroup); // leader or admin, checked in the service
router.post("/:id/resubmit", resubmitGroup);
router.post("/:id/enforce-deadline", authorize("admin", "super_admin"), enforceDeadline);
router.patch("/:id/payment-deadline", authorize("admin", "super_admin"), setPaymentDeadline);
router.get("/:id", getPurchasingGroup);
router.post("/", createPurchasingGroup);

router.patch(
  "/:id/cancel",
  authorize("admin", "super_admin"),
  cancelPurchasingGroup
);

export default router;