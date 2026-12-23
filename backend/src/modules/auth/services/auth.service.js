import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { Op } from "sequelize";
import {
  User,
  Contribution,
  GroupMember,
  WithdrawalRequest,
} from "../../../models/index.js";
import { env } from "../../../config/env.js";
import ApiError from "../../../utils/ApiError.js";
import { normalizePhone, phoneVariants } from "../../../utils/phone.js";
import { maskAccountNumber } from "../../../utils/mask.js";
import {
  isMailConfigured,
  sendMail,
  buildResetLink,
} from "../../../utils/mailer.js";
import {
  passwordResetEmail,
  googlePasswordSetupEmail,
  passwordChangedEmail,
} from "../../../utils/emailTemplates.js";

const ACCESS_TOKEN_EXPIRY = "15m";
const REFRESH_TOKEN_EXPIRY = "7d";

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes
const RESET_COOLDOWN_MS = 60 * 1000; // one email per account per minute
const RESET_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/; // 32 random bytes, base64url

const INVALID_LINK_MESSAGE =
  "This link is invalid or has expired. Please request a new one.";
const MAIL_UNAVAILABLE_MESSAGE =
  "Email sending isn't available right now. Please try again later.";
const MAIL_FAILED_MESSAGE =
  "We couldn't send the email right now. Please try again in a few minutes.";
const ACCOUNT_UNAVAILABLE_MESSAGE = "Your account is currently unavailable";
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(crypto.randomBytes(32).toString("hex"), 12);
const LOGIN_FAILED_MESSAGE =
  "Invalid email or password. If you signed up with Google, use Continue with Google.";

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

// NOTE: pass a user loaded with User.unscoped() (or just created) so that
// has_password is accurate. The default scope hides password_hash.
export function publicUser(user) {
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    profile_picture_url: user.profile_picture_url ?? null,
    has_password: Boolean(user.password_hash),
    // Sequelize exposes the timestamp as createdAt.
    created_at: user.createdAt ?? user.created_at,
  };
}

// ---------------------------------------------------------------------------
// Small helpers for the password-recovery flows
// ---------------------------------------------------------------------------
const generateResetToken = () => crypto.randomBytes(32).toString("base64url");

const hashResetToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

// Whole seconds only: MySQL DATETIME has no fractions, and JWT "iat" is in
// whole seconds, so this keeps the two comparable without rounding surprises.
const wholeSecondNow = () => new Date(Math.floor(Date.now() / 1000) * 1000);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Makes "nothing was sent" responses take about as long as real ones.
const randomDelay = () => sleep(250 + crypto.randomInt(0, 350));

function inCooldown(user) {
  if (!user.password_reset_token_hash || !user.password_reset_expires_at) {
    return false;
  }

  const issuedAt =
    new Date(user.password_reset_expires_at).getTime() - RESET_TOKEN_TTL_MS;

  return Date.now() - issuedAt < RESET_COOLDOWN_MS;
}

function logMailFailure(label, err) {
  // Never log tokens, links, addresses, bodies or keys.
  console.error(label, err?.name, err?.status ?? "", err?.code ?? "");
}

// Stores a hashed, 30-minute, single-use token (replacing any earlier one) and
// emails the link. If the email cannot be sent the token is removed again so
// the user can simply retry, and the caller gets a 503. The raw token exists
// only in memory for the duration of this call.
async function issueTokenAndEmail(user, buildMail) {
  const token = generateResetToken();
  const tokenHash = hashResetToken(token);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

  await User.update(
    {
      password_reset_token_hash: tokenHash,
      password_reset_expires_at: expiresAt,
    },
    { where: { id: user.id } }
  );

  try {
    const mail = buildMail(buildResetLink(token));

    await sendMail({
      to: user.email,
      toName: user.full_name,
      ...mail,
    });
  } catch (err) {
    try {
      await User.update(
        {
          password_reset_token_hash: null,
          password_reset_expires_at: null,
        },
        { where: { id: user.id, password_reset_token_hash: tokenHash } }
      );
    } catch {
      /* the token still expires on its own */
    }

    logMailFailure("Password email failed:", err);
    throw new ApiError(503, MAIL_FAILED_MESSAGE);
  }
}

// Best effort: a failed notice must never undo a successful password change.
async function sendPasswordChangedNotice(user, method) {
  if (!isMailConfigured()) return;

  try {
    await sendMail({
      to: user.email,
      toName: user.full_name,
      ...passwordChangedEmail({ name: user.full_name, method }),
    });
  } catch (err) {
    logMailFailure("Password-change notice failed:", err);
  }
}

async function findUserByResetToken(token) {
  if (typeof token !== "string" || !RESET_TOKEN_PATTERN.test(token)) {
    return null;
  }

  const user = await User.unscoped().findOne({
    where: {
      password_reset_token_hash: hashResetToken(token),
      password_reset_expires_at: { [Op.gt]: new Date() },
    },
  });

  if (!user || user.status !== "active") return null;

  return user;
}

export async function register(data) {
  const existing = await User.findOne({
    where: { email: data.email.trim().toLowerCase() },
  });

  if (existing) {
    throw new ApiError(409, "An account with this email already exists");
  }

  // Optional at registration. When given, it is stored in the same format used
  // everywhere else, and duplicates saved in older formats are caught too.
  let phone = null;

  if (data.phone && data.phone.trim()) {
    phone = normalizePhone(data.phone);

    const existingPhone = await User.findOne({
      where: { phone: { [Op.in]: phoneVariants(phone) } },
    });

    if (existingPhone) {
      throw new ApiError(409, "This phone number is already registered");
    }
  }

  const password_hash = await bcrypt.hash(data.password, 12);

  const user = await User.create({
    full_name: data.full_name.trim(),
    email: data.email.trim().toLowerCase(),
    phone,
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

  // Always run bcrypt, so timing doesn't reveal whether the account exists.
  const passwordMatches = await bcrypt.compare(
    data.password,
    user?.password_hash || DUMMY_PASSWORD_HASH
  );

  if (!user?.password_hash || !passwordMatches) {
    throw new ApiError(401, LOGIN_FAILED_MESSAGE);
  }

  if (user.status !== "active") {
    throw new ApiError(403, ACCOUNT_UNAVAILABLE_MESSAGE);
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
      throw new ApiError(403, ACCOUNT_UNAVAILABLE_MESSAGE);
    }
  } else {
    // 2. Existing account with the same (normalized) email?
    user = await User.unscoped().findOne({ where: { email } });

    if (user) {
      if (user.status !== "active") {
        throw new ApiError(403, ACCOUNT_UNAVAILABLE_MESSAGE);
      }

      if (user.google_id && user.google_id !== googleId) {
        throw new ApiError(
          409,
          "This account is already linked to a different Google account"
        );
      }

      // Stage 2 safety rule: an email/password account whose email was never
      // verified might have been registered by someone who does not own the
      // address. It is NOT linked, and nothing on it is changed. The owner
      // proves ownership through "Forgot password?" (the emailed link marks
      // the email as verified), after which Google linking works.
      if (user.password_hash && !user.email_verified_at) {
        throw new ApiError(
          409,
          "An account with this email already exists, but its email hasn't been verified yet. Use 'Forgot password?' to verify your email first, then you can continue with Google."
        );
      }

      // Verified (or password-less) account: link only. The role, password and
      // every other field stay untouched.
      try {
        await user.update({
          google_id: googleId,
          google_linked_at: new Date(),
          email_verified_at: user.email_verified_at || new Date(),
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
          email_verified_at: new Date(),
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

// ---------------------------------------------------------------------------
// Profile (Stage 3)
// ---------------------------------------------------------------------------

// Everything the account screens need, for the signed-in user only. Secrets
// (password hash, Google id, reset tokens) are never included, and the bank
// account number is masked to its last four digits.
export async function getMyProfile(userId) {
  const user = await User.unscoped().findByPk(userId);

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  // Is a withdrawal or refund still in progress? Admins pay refunds to the
  // bank details on file at that moment, so the Bank Details screen warns
  // before they are changed. null means "could not be determined".
  let hasOpenPayout = null;

  try {
    const mine = {
      model: GroupMember,
      as: "groupMember",
      attributes: [],
      where: { user_id: user.id },
      required: true,
    };

    const [openRefunds, openWithdrawals] = await Promise.all([
      Contribution.count({
        where: { type: "refund", status: "pending" },
        include: [mine],
      }),
      WithdrawalRequest.count({
        where: { status: { [Op.in]: ["requested", "awaiting_replacement"] } },
        include: [mine],
      }),
    ]);

    hasOpenPayout = openRefunds + openWithdrawals > 0;
  } catch (err) {
    console.error("Open payout check failed:", err?.name);
  }

  return {
    user: publicUser(user),
    security: {
      has_password: Boolean(user.password_hash),
      google_linked: Boolean(user.google_id),
      google_linked_at: user.google_linked_at,
      email_verified: Boolean(user.email_verified_at),
      email_verified_at: user.email_verified_at,
      password_changed_at: user.password_changed_at,
    },
    bank: {
      bank_name: user.bank_name,
      account_name: user.account_name,
      account_number_masked: maskAccountNumber(user.account_number),
      has_details: Boolean(user.account_number),
      has_open_payout: hasOpenPayout,
    },
  };
}

// The only way a user changes their own name or phone. The caller passes the
// id from the verified access token, so there is no way to target another
// user, and only whitelisted fields are ever written (never role, status,
// email, password or Google data).
export async function updateMyProfile(userId, changes) {
  const user = await User.unscoped().findByPk(userId);

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  if (user.status !== "active") {
    throw new ApiError(403, ACCOUNT_UNAVAILABLE_MESSAGE);
  }

  const updates = {};

  if (changes.full_name !== undefined) {
    updates.full_name = changes.full_name;
  }

  if (changes.phone !== undefined) {
    const normalized = normalizePhone(changes.phone);

    const existingPhone = await User.findOne({
      where: {
        phone: { [Op.in]: phoneVariants(normalized) },
        id: { [Op.ne]: user.id },
      },
    });

    if (existingPhone) {
      throw new ApiError(409, "This phone number is already registered");
    }

    updates.phone = normalized;
  }

  const fields = Object.keys(updates);

  if (fields.length) {
    try {
      await user.update(updates, { fields });
    } catch (err) {
      if (err.name === "SequelizeUniqueConstraintError") {
        throw new ApiError(409, "This phone number is already registered");
      }
      throw err;
    }
  }

  return publicUser(user);
}

// Kept for the onboarding flow. Same rules as the profile update.
export async function updateMyPhone(userId, phone) {
  return updateMyProfile(userId, { phone });
}

// ---------------------------------------------------------------------------
// Forgot password / reset password / set password (Google-only accounts)
// ---------------------------------------------------------------------------

// Always resolves the same way for every address, so it never reveals whether
// an account exists. The only exceptions are errors that are identical for all
// addresses (email not configured) or that need an email send to have failed.
export async function forgotPassword({ email }) {
  if (!isMailConfigured()) {
    throw new ApiError(503, MAIL_UNAVAILABLE_MESSAGE);
  }

  const user = await User.unscoped().findOne({
    where: { email: email.trim().toLowerCase() },
  });

  if (!user || user.status !== "active" || inCooldown(user)) {
    await randomDelay();
    return;
  }

  await issueTokenAndEmail(user, (link) =>
    user.password_hash
      ? passwordResetEmail({ name: user.full_name, link })
      : googlePasswordSetupEmail({
          name: user.full_name,
          link,
          reason: "forgot",
        })
  );
}

export async function validateResetToken({ token }) {
  const user = await findUserByResetToken(token);

  if (!user) {
    throw new ApiError(400, INVALID_LINK_MESSAGE);
  }

  return { valid: true, purpose: user.password_hash ? "reset" : "set" };
}

// Does not log the user in. Every earlier session becomes invalid.
export async function resetPassword({ token, password }) {
  const user = await findUserByResetToken(token);

  if (!user) {
    throw new ApiError(400, INVALID_LINK_MESSAGE);
  }

  const hadPassword = Boolean(user.password_hash);
  const password_hash = await bcrypt.hash(password, 12);
  const now = wholeSecondNow();

  // The conditional WHERE makes the token single-use even under a race: only
  // one of two simultaneous requests can match the token and update the row.
  const [updated] = await User.update(
    {
      password_hash,
      password_changed_at: now,
      email_verified_at: user.email_verified_at || now,
      password_reset_token_hash: null,
      password_reset_expires_at: null,
    },
    {
      where: {
        id: user.id,
        password_reset_token_hash: hashResetToken(token),
        password_reset_expires_at: { [Op.gt]: new Date() },
      },
    }
  );

  if (updated !== 1) {
    throw new ApiError(400, INVALID_LINK_MESSAGE);
  }

  // Not awaited on purpose: the password is already changed.
  sendPasswordChangedNotice(user, hadPassword ? "reset" : "set");
}

// Authenticated. Wrong current password is a 400 (never 401) because the
// frontend treats a 401 as an expired access token and would retry.
export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.unscoped().findByPk(userId);

  if (!user || user.status !== "active") {
    throw new ApiError(403, ACCOUNT_UNAVAILABLE_MESSAGE);
  }

  if (!user.password_hash) {
    throw new ApiError(
      400,
      "Your account doesn't have a password yet. Use 'Set a password' instead."
    );
  }

  const currentMatches = await bcrypt.compare(
    currentPassword,
    user.password_hash
  );

  if (!currentMatches) {
    throw new ApiError(400, "Your current password is incorrect");
  }

  if (await bcrypt.compare(newPassword, user.password_hash)) {
    throw new ApiError(
      400,
      "Your new password must be different from your current password"
    );
  }

  const password_hash = await bcrypt.hash(newPassword, 12);

  await user.update({
    password_hash,
    password_changed_at: wholeSecondNow(),
    password_reset_token_hash: null,
    password_reset_expires_at: null,
  });

  sendPasswordChangedNotice(user, "change");

  // Fresh tokens keep this device signed in. Tokens issued before the change
  // are rejected by authenticate() and refresh().
  return {
    user: publicUser(user),
    ...generateTokens(user),
  };
}

// Authenticated, Google-only accounts. Ownership of the email is proven by the
// emailed link; nothing is created until that link is used.
export async function requestPasswordSetup(userId) {
  const user = await User.unscoped().findByPk(userId);

  if (!user || user.status !== "active") {
    throw new ApiError(403, ACCOUNT_UNAVAILABLE_MESSAGE);
  }

  if (user.password_hash) {
    throw new ApiError(
      400,
      "Your account already has a password. Use Change Password instead."
    );
  }

  if (!isMailConfigured()) {
    throw new ApiError(503, MAIL_UNAVAILABLE_MESSAGE);
  }

  if (inCooldown(user)) {
    throw new ApiError(
      429,
      "A link was sent a moment ago. Please check your inbox, or wait a minute and try again."
    );
  }

  await issueTokenAndEmail(user, (link) =>
    googlePasswordSetupEmail({ name: user.full_name, link, reason: "set" })
  );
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

  const user = await User.unscoped().findByPk(payload.sub);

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

  return {
    user: publicUser(user),
    ...generateTokens(user),
  };
}

export async function getProfile(userId) {
  const user = await User.unscoped().findByPk(userId);

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  return publicUser(user);
}