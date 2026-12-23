import { Router } from "express";
import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";
import { receiveProfilePicture } from "../../../middlewares/upload.js";

import {
  getUsers,
  createNewUser,
  changeUserRole,
  changeUserStatus,
  uploadMyProfilePicture,
  removeMyProfilePicture,
} from "../controllers/user.controller.js";

const router = Router();

router.use(authenticate);

// Self-service, for every signed-in role. These work only on the signed-in
// user and must stay ABOVE the admin-only guard below.
router.put("/me/profile-picture", receiveProfilePicture, uploadMyProfilePicture);
router.delete("/me/profile-picture", removeMyProfilePicture);

router.use(authorize("admin", "super_admin"));

router.get("/", getUsers);
router.post("/", createNewUser);
router.patch("/:id/role", changeUserRole);
router.patch("/:id/status", changeUserStatus);

export default router;