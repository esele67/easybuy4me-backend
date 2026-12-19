import { Router } from "express";
import { z } from "zod";
import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";
import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";
import * as service from "../services/resolution.service.js";

const router = Router();
router.use(authenticate);

const id = z.coerce.number().int().positive();
const text = z.string().trim().min(5, "Write at least 5 characters.").max(500);

const parse = (schema, value) => {
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiError(400, result.error.issues[0].message);
  return result.data;
};
const run = (handler, message) =>
  asyncHandler(async (req, res) => {
    const data = await handler(req);
    res.json({ success: true, message, data });
  });
const admin = authorize("admin", "super_admin");

// Leader routes check leader_id in the service.
router.get("/group/:groupId", run((req) => service.leaderOverview(parse(id, req.params.groupId), req.user)));
router.post("/", run((req) => service.submit(parse(z.object({ withdrawal_request_id: id, explanation: text }), req.body), req.user), "Request submitted."));
router.post("/:id/reply", run((req) => service.reply(parse(id, req.params.id), parse(text, req.body?.message), req.user), "Reply sent."));
router.post("/:id/finalize", run((req) => service.finalize(parse(id, req.params.id), req.user), "Group quantity reduced."));

router.get("/", admin, run((req) => service.listResolutions(req.query.status || null)));
router.get("/:id", admin, run((req) => service.getResolution(parse(id, req.params.id))));
router.post("/:id/review", admin, run((req) => service.review(
  parse(id, req.params.id),
  parse(z.object({
    action: z.enum(["approve", "reject", "info"]),
    note: z.string().trim().max(500).optional().nullable(),
  }), req.body),
  req.user
), "Decision saved."));

export default router;