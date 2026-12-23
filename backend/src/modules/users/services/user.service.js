
import bcrypt from "bcryptjs";
import { Op } from "sequelize";
import { User } from "../../../models/index.js";
import ApiError from "../../../utils/ApiError.js";
import { newPasswordSchema } from "../../auth/validators/auth.validator.js";

export async function listUsers({ page = 1, limit = 20, search = "" }) {
  page = Math.max(Number(page) || 1, 1);
  limit = Math.min(Math.max(Number(limit) || 20, 1), 100);

  const where = {};

  if (search.trim()) {
    where[Op.or] = [
      { full_name: { [Op.like]: `%${search.trim()}%` } },
      { email: { [Op.like]: `%${search.trim()}%` } },
      { phone: { [Op.like]: `%${search.trim()}%` } },
    ];
  }

  const { rows, count } = await User.findAndCountAll({
    where,
    attributes: { exclude: ["password_hash"] },
    order: [["createdAt", "DESC"]],
    limit,
    offset: (page - 1) * limit,
  });

  return {
    users: rows,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
}

export async function createUser(data, actor) {
  // Admins cannot create other admins.
  // Only super admins can create admin accounts.
  if (data.role === "admin" && actor.role !== "super_admin") {
    throw new ApiError(403, "Only a super admin can create admin accounts");
  }

  const email = data.email.trim().toLowerCase();
  const phone = data.phone?.trim() || null;

  const existingEmail = await User.findOne({
    where: { email },
  });

  if (existingEmail) {
    throw new ApiError(409, "An account with this email already exists");
  }

  if (phone) {
    const existingPhone = await User.findOne({
      where: { phone },
    });

    if (existingPhone) {
      throw new ApiError(409, "This phone number is already registered");
    }
  }

  const checked = newPasswordSchema.safeParse(data.password);
  if (!checked.success) {
    throw new ApiError(400, checked.error.issues[0].message);
  }

  const password_hash = await bcrypt.hash(data.password, 12);

  const user = await User.create({
    full_name: data.full_name.trim(),
    email,
    phone,
    password_hash,
    role: data.role,
    status: "active",
  });

  const safeUser = user.get({ plain: true });
  delete safeUser.password_hash;

  return safeUser;
}

export async function updateUserRole(userId, role, actor) {
  const user = await User.findByPk(userId);

  if (!user) throw new ApiError(404, "User not found");

  if (String(user.id) === String(actor.id)) {
    throw new ApiError(400, "You cannot change your own role");
  }

  if (role === "super_admin") {
    throw new ApiError(403, "Super admin roles cannot be assigned through this action");
  }

  if (role === "admin" && actor.role !== "super_admin") {
    throw new ApiError(403, "Only a super admin can assign the admin role");
  }

  if (user.role === "super_admin" && actor.role !== "super_admin") {
    throw new ApiError(403, "Only a super admin can change this account");
  }

  user.role = role;
  await user.save();

  return user;
}

export async function updateUserStatus(userId, status, actor) {
  const user = await User.findByPk(userId);

  if (!user) throw new ApiError(404, "User not found");

  if (String(user.id) === String(actor.id)) {
    throw new ApiError(400, "You cannot suspend your own account");
  }

  if (user.role === "super_admin" && actor.role !== "super_admin") {
    throw new ApiError(403, "Only a super admin can change this account");
  }

  if (user.role === "super_admin" && status === "suspended") {
    const activeSuperAdmins = await User.count({
      where: { role: "super_admin", status: "active" },
    });

    if (activeSuperAdmins <= 1) {
      throw new ApiError(400, "Cannot suspend the last active super admin");
    }
  }

  user.status = status;
  await user.save();

  return user;
}
