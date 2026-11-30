
import { Router } from "express";

import authenticate from "../../../middlewares/authenticate.js";
import authorize from "../../../middlewares/authorize.js";
import upload from "../../../middlewares/upload.js";

import {
  uploadProfilePhoto,
  uploadProductImage,
  uploadGroupImage,
  uploadDeliveryProof,
  uploadSupportAttachment
} from "../controllers/upload.controller.js";

const router = Router();

router.use(authenticate);

// Any authenticated user can upload their profile photo.
router.post(
  "/profile",
  upload.single("file"),
  uploadProfilePhoto
);

// Only administrators can upload product images.
router.post(
  "/products",
  authorize("admin", "super_admin"),
  upload.single("file"),
  uploadProductImage
);

// Group leaders and administrators can upload group images.
router.post(
  "/groups",
  authorize("admin", "super_admin", "group_leader"),
  upload.single("file"),
  uploadGroupImage
);

// Members, group leaders and administrators can upload delivery proof.
router.post(
  "/delivery-proof",
  authorize("admin", "super_admin", "group_leader", "member"),
  upload.single("file"),
  uploadDeliveryProof
);

// Any authenticated user can upload a support attachment.
router.post(
  "/support",
  upload.single("file"),
  uploadSupportAttachment
);

export default router;
