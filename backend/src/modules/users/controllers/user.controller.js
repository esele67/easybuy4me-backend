import {
  listUsers,
  createUser,
  updateUserRole,
  updateUserStatus,
} from "../services/user.service.js";

import {
  setProfilePicture,
  removeProfilePicture,
} from "../services/profilePicture.service.js";

import {
  createUserSchema,
  updateRoleSchema,
  updateStatusSchema,
} from "../validators/user.validator.js";

export async function getUsers(req, res) {
  const result = await listUsers(req.query);

  res.json({
    success: true,
    data: result,
  });
}

export async function createNewUser(req, res) {
  const data = createUserSchema.parse(req.body);

  const user = await createUser(data, req.user);

  res.status(201).json({
    success: true,
    message: "User created successfully",
    data: { user },
  });
}

export async function changeUserRole(req, res) {
  const { role } = updateRoleSchema.parse(req.body);

  const user = await updateUserRole(
    req.params.id,
    role,
    req.user
  );

  res.json({
    success: true,
    message: "User role updated",
    data: { user },
  });
}

export async function changeUserStatus(req, res) {
  const { status } = updateStatusSchema.parse(req.body);

  const user = await updateUserStatus(
    req.params.id,
    status,
    req.user
  );

  res.json({
    success: true,
    message: "User status updated",
    data: { user },
  });
}

// The user id always comes from the access token, never from the request.
export async function uploadMyProfilePicture(req, res) {
  const user = await setProfilePicture(req.user.id, req.file);

  res.json({
    success: true,
    message: "Profile picture updated",
    data: { user },
  });
}

export async function removeMyProfilePicture(req, res) {
  const user = await removeProfilePicture(req.user.id);

  res.json({
    success: true,
    message: "Profile picture removed",
    data: { user },
  });
}