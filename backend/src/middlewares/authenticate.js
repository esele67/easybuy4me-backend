import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User } from "../models/index.js";
import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";

const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    throw new ApiError(401, "Authentication required");
  }

  const token = header.split(" ")[1];

  let payload;

  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
  } catch {
    throw new ApiError(401, "Invalid or expired access token");
  }

  if (payload.type !== "access") {
    throw new ApiError(401, "Invalid access token");
  }

  const user = await User.findByPk(payload.sub);

  if (!user || user.status !== "active") {
    throw new ApiError(401, "Account unavailable");
  }

  // Sessions started before the last password change or reset are revoked.
  if (user.password_changed_at) {
    const changedAt = Math.floor(
      new Date(user.password_changed_at).getTime() / 1000
    );

    if (typeof payload.iat !== "number" || payload.iat < changedAt) {
      throw new ApiError(401, "Session expired. Please sign in again.");
    }
  }

  req.user = user;
  next();
});

export default authenticate;