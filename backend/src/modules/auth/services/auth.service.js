
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import { User } from "../../../models/index.js";
import { env } from "../../../config/env.js";
import ApiError from "../../../utils/ApiError.js";

const ACCESS_TOKEN_EXPIRY = "15m";
const REFRESH_TOKEN_EXPIRY = "7d";

const googleClient = new OAuth2Client();
const GOOGLE_ISSUERS = ["accounts.google.com", "https://accounts.google.com"];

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

// Accept Nigerian mobile numbers and store them in +234 format.
function normalizeNigerianPhone(phone) {
  const cleaned = String(phone).replace(/[\s\-().]/g, "");

  let nationalNumber;

  if (/^0[789]\d{9}$/.test(cleaned)) {
    nationalNumber = cleaned.slice(1);
  } else if (/^234[789]\d{9}$/.test(cleaned)) {
    nationalNumber = cleaned.slice(3);
  } else if (/^\+234[789]\d{9}$/.test(cleaned)) {
    nationalNumber = cleaned.slice(4);
  } else {
    throw new ApiError(
      400,
      "Enter a valid Nigerian mobile number, e.g. 08012345678"
    );
  }

  return `+234${nationalNumber}`;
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

  // Google-only accounts have no password yet.
  if (!user.password_hash) {
    throw new ApiError(
      401,
      "This account uses Google sign-in. Please continue with Google."
    );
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

async function verifyGoogleCredential(credential) {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();

  if (!clientId) {
    throw new ApiError(503, "Google sign-in is not configured on the server");
  }

  let payload;

  try {
    // Verifies signature (Google's public keys), expiry, issuer and audience.
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: clientId,
    });

    payload = ticket.getPayload();
  } catch (err) {
    console.warn("Google token verification failed:", err.message);
    throw new ApiError(401, "Invalid or expired Google credential");
  }

  // Defence in depth: re-check the critical claims explicitly.
  if (
    !payload ||
    !GOOGLE_ISSUERS.includes(payload.iss) ||
    payload.aud !== clientId ||
    !payload.sub ||
    !payload.email
  ) {
    throw new ApiError(401, "Invalid Google credential");
  }

  if (payload.email_verified !== true) {
    throw new ApiError(403, "Your Google email address is not verified");
  }

  return payload;
}

export async function googleAuth({ credential }) {
  const google = await verifyGoogleCredential(credential);

  const email = google.email.trim().toLowerCase();
  const googleId = String(google.sub);

  if (email.length > 190) {
    throw new ApiError(400, "Email address is too long");
  }

  let isNewUser = false;

  // 1. Already linked to this Google account?
  let user = await User.unscoped().findOne({ where: { google_id: googleId } });

  if (user) {
    if (user.status !== "active") {
      throw new ApiError(403, "Your account is currently unavailable");
    }
  } else {
    // 2. Existing account with the same (normalized) email?
    user = await User.unscoped().findOne({ where: { email } });

    if (user) {
      if (user.status !== "active") {
        throw new ApiError(403, "Your account is currently unavailable");
      }

      if (user.google_id && user.google_id !== googleId) {
        throw new ApiError(
          409,
          "This account is already linked to a different Google account"
        );
      }

      // Link only. The role and every other field stay untouched.
      try {
        await user.update({
          google_id: googleId,
          google_linked_at: new Date(),
        });
      } catch (err) {
        if (err.name === "SequelizeUniqueConstraintError") {
          throw new ApiError(
            409,
            "This Google account is already linked to another user"
          );
        }
        throw err;
      }
    } else {
      // 3. Brand-new user. The role is always "member".
      let fullName = (google.name || "").trim();
      if (fullName.length < 2) fullName = email.split("@")[0];

      try {
        user = await User.create({
          full_name: fullName.slice(0, 150),
          email,
          phone: null,
          password_hash: null,
          google_id: googleId,
          google_linked_at: new Date(),
          role: "member",
        });
        isNewUser = true;
      } catch (err) {
        if (err.name === "SequelizeUniqueConstraintError") {
          throw new ApiError(
            409,
            "An account with this email already exists. Please try again."
          );
        }
        throw err;
      }
    }
  }

  return {
    user: publicUser(user),
    ...generateTokens(user),
    is_new_user: isNewUser,
  };
}

export async function updateMyPhone(userId, phone) {
  const user = await User.findByPk(userId);

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  if (user.status !== "active") {
    throw new ApiError(403, "Your account is currently unavailable");
  }

  const normalizedPhone = normalizeNigerianPhone(phone);

  const existingPhone = await User.findOne({
    where: { phone: normalizedPhone },
  });

  if (
    existingPhone &&
    String(existingPhone.id) !== String(user.id)
  ) {
    throw new ApiError(409, "This phone number is already registered");
  }

  try {
    await user.update({ phone: normalizedPhone });
  } catch (err) {
    if (err.name === "SequelizeUniqueConstraintError") {
      throw new ApiError(409, "This phone number is already registered");
    }
    throw err;
  }

  return publicUser(user);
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
