
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { User } from "../../../models/index.js";
import { env } from "../../../config/env.js";
import ApiError from "../../../utils/ApiError.js";

const ACCESS_TOKEN_EXPIRY = "15m";
const REFRESH_TOKEN_EXPIRY = "7d";

function generateTokens(user) {
  const payload = {
    sub: String(user.id),
    role: user.role,
  };

  return {
    accessToken: jwt.sign(
      { ...payload, type: "access" },
      env.JWT_ACCESS_SECRET,
      { expiresIn: ACCESS_TOKEN_EXPIRY }
    ),
    refreshToken: jwt.sign(
      { ...payload, type: "refresh" },
      env.JWT_REFRESH_SECRET,
      { expiresIn: REFRESH_TOKEN_EXPIRY }
    ),
  };
}

function publicUser(user) {
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    created_at: user.created_at,
  };
}

export async function register(data) {
  const existing = await User.findOne({
    where: { email: data.email.trim().toLowerCase() },
  });

  if (existing) {
    throw new ApiError(409, "An account with this email already exists");
  }

  if (data.phone) {
    const existingPhone = await User.findOne({
      where: { phone: data.phone.trim() },
    });

    if (existingPhone) {
      throw new ApiError(409, "This phone number is already registered");
    }
  }

  const password_hash = await bcrypt.hash(data.password, 12);

  const user = await User.create({
    full_name: data.full_name.trim(),
    email: data.email.trim().toLowerCase(),
    phone: data.phone?.trim() || null,
    password_hash,
    role: "member",
  });

  return {
    user: publicUser(user),
    ...generateTokens(user),
  };
}

export async function login(data) {
  const user = await User.unscoped().findOne({
    where: { email: data.email.trim().toLowerCase() },
  });

  if (!user) {
    throw new ApiError(401, "Invalid email or password");
  }

  const passwordMatches = await bcrypt.compare(
    data.password,
    user.password_hash
  );

  if (!passwordMatches) {
    throw new ApiError(401, "Invalid email or password");
  }

  if (user.status !== "active") {
    throw new ApiError(403, "Your account is currently unavailable");
  }

  return {
    user: publicUser(user),
    ...generateTokens(user),
  };
}

export async function refresh(refreshToken) {
  let payload;

  try {
    payload = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET);
  } catch {
    throw new ApiError(401, "Invalid or expired refresh token");
  }

  if (payload.type !== "refresh") {
    throw new ApiError(401, "Invalid refresh token");
  }

  const user = await User.findByPk(payload.sub);

  if (!user || user.status !== "active") {
    throw new ApiError(401, "Account unavailable");
  }

  return {
    user: publicUser(user),
    ...generateTokens(user),
  };
}

export async function getProfile(userId) {
  const user = await User.findByPk(userId);

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  return publicUser(user);
}
