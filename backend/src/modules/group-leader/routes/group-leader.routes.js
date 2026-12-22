import { Router } from "express";
import { z } from "zod";

import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";
import asyncHandler from "../../../utils/asyncHandler.js";
import ApiError from "../../../utils/ApiError.js";
import * as leader from "../services/leader.service.js";
import * as terms from "../services/terms.service.js";
import * as rules from "../services/rules.service.js";
import * as approval from "../services/approval.service.js";

const router = Router();
router.use(authenticate);

const admin = authorize("admin", "super_admin");
const id = z.coerce.number().int().positive();

function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiError(400, result.error.issues[0].message);
  return result.data;
}

const send = (run) =>
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: await run(req) });
  });

const limit = z.number().int().min(0).max(1000000).nullable();
const rulesSchema = z
  .object({
    min_target_quantity: limit,
    max_target_quantity: limit,
    max_units_per_member: z.number().int().min(1).max(65535).nullable(),
    min_replacement_days: z.number().int().min(0).max(365).nullable(),
    max_replacement_days: z.number().int().min(0).max(365).nullable(),
    contribution_modes: z.array(z.enum(["flexible", "scheduled", "suggested"])).min(1),
    penalty_options: z.array(z.number().min(0)).max(10),
    require_group_price: z.boolean(),
    leader_can_approve_group: z.boolean(),
  })
  .partial()
  .strict();

const inviteSchema = z
  .object({
    email: z.string().trim().email().max(190).optional(),
    phone: z.string().trim().min(7).max(20).optional(),
  })
  .refine((v) => Boolean(v.email) !== Boolean(v.phone), "Enter an email address or a phone number.");

// Platform rules and group prices
router.get("/rules", send(() => rules.getRules()));
router.put("/rules", admin, send((req) => rules.saveRules(parse(rulesSchema, req.body))));
router.get("/products", send(() => rules.listProductsWithPrices()));
router.put(
  "/products/:productId/group-price",
  admin,
  send((req) => {
    const { price } = parse(z.object({ price: z.coerce.number().positive().max(999999999999) }), req.body);
    return rules.setGroupPrice(parse(id, req.params.productId), price, req.user);
  })
);

// Group requests: Admin sets each group's own price and approves or declines it
const approveSchema = z.object({
  group_price: z.coerce.number().positive().max(999999999999),
  replacement_period_days: z.coerce.number().int().min(0).max(365),
  penalty_amount: z.coerce.number().min(0).max(999999999999).default(0),
  payment_deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format.").optional(),
  note: z.string().trim().max(500).optional(),
});
router.get("/requests", admin, send(() => approval.listRequests()));
router.post(
  "/requests/:groupId/approve",
  admin,
  asyncHandler(async (req, res) => {
    await approval.approveRequest(parse(id, req.params.groupId), parse(approveSchema, req.body), req.user);
    res.json({ success: true, message: "Group approved and opened to members." });
  })
);
router.post(
  "/requests/:groupId/reject",
  admin,
  asyncHandler(async (req, res) => {
    const { note } = parse(z.object({ note: z.string().trim().min(3, "Give the leader a reason.").max(400) }), req.body);
    await approval.rejectRequest(parse(id, req.params.groupId), note, req.user);
    res.json({ success: true, message: "Request declined." });
  })
);

// Group terms (members and prospective members)
router.get("/groups/:groupId/terms", send((req) => terms.getTerms(parse(id, req.params.groupId), req.user)));
router.post(
  "/groups/:groupId/terms/accept",
  send((req) => {
    const { version } = parse(z.object({ version: id }), req.body);
    return terms.acceptTerms(parse(id, req.params.groupId), version, req.user);
  })
);

// Leader views: ownership is checked in the service
router.get("/dashboard", send((req) => leader.getDashboard(req.user.id)));

const groupView = (path, run) =>
  router.get(path, send((req) => run(parse(id, req.params.groupId), req.user)));

groupView("/groups/:groupId", leader.getGroupOverview);
groupView("/groups/:groupId/members", leader.getGroupMembers);
groupView("/groups/:groupId/withdrawals", leader.getGroupWithdrawals);
groupView("/groups/:groupId/orders", leader.getGroupOrders);
groupView("/groups/:groupId/activity", leader.getGroupActivity);

router.post(
  "/groups/:groupId/withdrawals/:withdrawalId/invite",
  asyncHandler(async (req, res) => {
    await leader.inviteReplacement(
      parse(id, req.params.groupId),
      parse(id, req.params.withdrawalId),
      parse(inviteSchema, req.body),
      req.user
    );
    res.json({
      success: true,
      message: "If that account is eligible, an invitation has been sent.",
    });
  })
);

export default router;
