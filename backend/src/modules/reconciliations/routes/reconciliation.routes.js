import { Router } from "express";

import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";
import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";

import {
  previewReconciliation,
  finalizeReconciliation,
  getReconciliationHistory,
} from "../controllers/reconciliation.controller.js";
import {
  reconciliationOrderIdSchema,
  finalizeReconciliationSchema,
} from "../validators/reconciliation.validator.js";
import * as groups from "../services/group-reconciliation.service.js";

const router = Router();

router.use(authenticate);
router.use(authorize("admin", "super_admin"));

const groupId = (req) => {
  const result = reconciliationOrderIdSchema.safeParse({ orderId: req.params.groupId });
  if (!result.success) throw new ApiError(400, "Invalid group.");
  return result.data.orderId;
};
const send = (res, data, status = 200) => res.status(status).json({ success: true, data });

router.get("/groups", asyncHandler(async (req, res) => {
  send(res, { groups: await groups.listGroups() });
}));

router.get("/groups/:groupId/preview", asyncHandler(async (req, res) => {
  send(res, await groups.preview(groupId(req)));
}));

router.post("/groups/:groupId/finalize", asyncHandler(async (req, res) => {
  const body = finalizeReconciliationSchema.safeParse(req.body || {});
  if (!body.success) throw new ApiError(400, "Notes are too long.");
  const reconciliation = await groups.finalize(groupId(req), req.user, body.data.notes);
  send(res, { reconciliation }, 201);
}));

router.get("/groups/:groupId/history", asyncHandler(async (req, res) => {
  send(res, { reconciliations: await groups.history(groupId(req)) });
}));

// Records of old group orders.
router.get("/orders/:orderId/preview", previewReconciliation);
router.post("/orders/:orderId/finalize", finalizeReconciliation);
router.get("/orders/:orderId/history", getReconciliationHistory);

export default router;