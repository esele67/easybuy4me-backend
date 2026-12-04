import {
  listUsers,
  updateUserRole,
  updateUserStatus,
} from "../services/user.service.js";

import {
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