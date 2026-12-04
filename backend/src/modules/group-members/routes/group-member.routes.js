import { Router } from "express";

import authenticate from "../../../middlewares/authenticate.js";

import {
  joinGroup,
  getGroupMembers,
  getMyMemberships,
} from "../controllers/group-member.controller.js";

const router = Router();

router.use(authenticate);

router.get("/me", getMyMemberships);

router.post("/groups/:groupId/join", joinGroup);

router.get("/groups/:groupId", getGroupMembers);

export default router;