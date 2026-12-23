import crypto from "node:crypto";
import { User } from "../../../models/index.js";
import ApiError from "../../../utils/ApiError.js";
import { publicUser } from "../../auth/services/auth.service.js";
import {
  PROFILE_PICTURE_FOLDER,
  uploadProfileImage,
  deleteCloudinaryImage,
} from "../../uploads/services/upload.service.js";

async function findActiveUser(userId) {
  const user = await User.unscoped().findByPk(userId);

  if (!user) throw new ApiError(404, "User not found");

  if (user.status !== "active") {
    throw new ApiError(403, "Your account is currently unavailable");
  }

  return user;
}

// Only ever delete an image that was uploaded for this same user.
const isOwnPicture = (publicId, userId) =>
  Boolean(publicId) &&
  publicId.startsWith(`${PROFILE_PICTURE_FOLDER}/user-${userId}-`);

// Used after the database is already correct, so a failure here must not fail
// the request. The id is logged so the file can be removed by hand.
async function deleteQuietly(publicId) {
  try {
    await deleteCloudinaryImage(publicId);
  } catch (error) {
    console.error("Unused profile picture not deleted:", publicId, error?.name);
  }
}

// A database error can happen after the row was actually written, so check
// before throwing away the new image.
async function deleteIfNotSaved(userId, publicId) {
  try {
    const current = await User.unscoped().findByPk(userId);

    if (current?.profile_picture_public_id === publicId) return;
  } catch {
    console.error("Profile picture may be unused:", publicId);
    return;
  }

  await deleteQuietly(publicId);
}

export async function setProfilePicture(userId, file) {
  const user = await findActiveUser(userId);
  const previousId = user.profile_picture_public_id;

  // 1. Upload the new image. If this fails, nothing has changed.
  let uploaded;

  try {
    uploaded = await uploadProfileImage(
      file,
      `user-${user.id}-${crypto.randomUUID()}`
    );
  } catch (error) {
    console.error("Profile picture upload failed:", error?.http_code ?? "", error?.name ?? "");

    if (error?.http_code === 400) {
      throw new ApiError(400, "That file could not be read as an image. Please choose another.");
    }

    throw new ApiError(502, "We couldn't upload your picture right now. Please try again.");
  }

  // 2. Save it. The WHERE clause stops two uploads at the same moment from
  //    overwriting each other and leaving an image behind.
  let updated;

  try {
    [updated] = await User.update(
      {
        profile_picture_url: uploaded.url,
        profile_picture_public_id: uploaded.publicId,
      },
      { where: { id: user.id, profile_picture_public_id: previousId ?? null } }
    );
  } catch (error) {
    await deleteIfNotSaved(user.id, uploaded.publicId);
    throw error;
  }

  if (updated !== 1) {
    await deleteQuietly(uploaded.publicId);
    throw new ApiError(409, "Your picture was changed at the same time. Please try again.");
  }

  // 3. Only now remove the old image.
  if (isOwnPicture(previousId, user.id)) {
    await deleteQuietly(previousId);
  }

  return publicUser(await User.unscoped().findByPk(user.id));
}

export async function removeProfilePicture(userId) {
  const user = await findActiveUser(userId);
  const publicId = user.profile_picture_public_id;

  // Nothing to remove: succeed without doing anything.
  if (!user.profile_picture_url && !publicId) return publicUser(user);

  // Delete from Cloudinary first. If that fails the database is left as it is,
  // so the user can retry and no publicly reachable image is forgotten.
  if (isOwnPicture(publicId, user.id)) {
    try {
      await deleteCloudinaryImage(publicId);
    } catch (error) {
      console.error("Profile picture delete failed:", publicId, error?.name);
      throw new ApiError(502, "We couldn't remove your picture right now. Please try again.");
    }
  }

  await User.update(
    { profile_picture_url: null, profile_picture_public_id: null },
    { where: { id: user.id, profile_picture_public_id: publicId ?? null } }
  );

  return publicUser(await User.unscoped().findByPk(user.id));
}