import { Router } from "express";
import { z } from "zod";
import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";
import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";
import { MODE, ARCHIVE } from "../services/cleanupPolicy.js";
import * as service from "../services/dataCleanup.service.js";

const router = Router();
router.use(authenticate, authorize("admin", "super_admin"));

const id = z.coerce.number().int().positive();
const selection = z.object({ category: z.string(), ids: z.array(id).min(1).max(50) });
const deletion = selection.extend({
  token: z.string().length(64), confirm: z.literal(true),
  confirmText: z.string().optional(), reason: z.string().max(500).optional(),
});
const parse = (schema, value) => {
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiError(400, "Invalid request.");
  return result.data;
};
const handle = (run) => asyncHandler(async (req, res) => res.json({ success: true, data: await run(req) }));

router.get("/config", handle(() => ({ mode: MODE, categories: Object.keys(service.CATEGORIES), archivable: Object.keys(ARCHIVE) })));
router.post("/preview-deletion", handle((req) => {
  const body = parse(selection, req.body);
  return service.preview(body.category, body.ids);
}));
router.post(["/delete", "/bulk-delete"], handle((req) => {
  const body = parse(deletion, req.body);
  return service.remove(body.category, body, req.user);
}));
router.get("/:category", handle((req) => service.list(req.params.category, req.query)));
router.get("/:category/:id", handle((req) => service.detail(req.params.category, parse(id, req.params.id))));
router.post("/:category/:id/archive", handle((req) =>
  service.archive(req.params.category, parse(id, req.params.id), req.user, String(req.body?.reason || "").slice(0, 500))));

export default router;