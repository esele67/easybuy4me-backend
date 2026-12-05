
import { Router } from "express";
import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";

import {
  getUsers,
  createNewUser,
  changeUserRole,
  changeUserStatus,
} from "../controllers/user.controller.js";

const router = Router();

router.use(authenticate);
router.use(authorize("admin", "super_admin"));

router.get("/", getUsers);
router.post("/", createNewUser);
router.patch("/:id/role", changeUserRole);
router.patch("/:id/status", changeUserStatus);

export default router;
