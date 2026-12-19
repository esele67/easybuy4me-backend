// Integration tests for forgot / reset / change / set password.
//
// - Runs ONLY when RUN_DB_TESTS=1, and only against a LOCAL database
//   (DB_HOST must be localhost or 127.0.0.1).
// - The email provider is MOCKED (globalThis.fetch is replaced). No real email
//   is sent, so passing these tests does NOT prove real email delivery works.
// - It creates throwaway users (@example.test) and deletes them afterwards.

import { describe, it, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const RUN = process.env.RUN_DB_TESTS === "1";

const MAIL_KEYS = [
  "EMAIL_DELIVERY_ENABLED",
  "BREVO_API_KEY",
  "MAIL_FROM_EMAIL",
  "FRONTEND_URL",
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const statusOf = (err) => err?.statusCode ?? err?.status;

describe(
  "password flows (local DB, MOCKED email provider)",
  { skip: RUN ? false : "set RUN_DB_TESTS=1 to run against your LOCAL database" },
  () => {
    let svc;
    let models;
    let jwt;
    let bcrypt;
    let env;

    const createdIds = [];
    const realFetch = globalThis.fetch;
    const savedEnv = {};
    let mailRequests;

    const sha256 = (value) =>
      crypto.createHash("sha256").update(value).digest("hex");

    const fresh = (id) => models.User.unscoped().findByPk(id);

    function mockProvider(status = 201) {
      mailRequests = [];
      globalThis.fetch = async (url, init) => {
        mailRequests.push({ url: String(url), body: JSON.parse(init.body) });
        return new Response(
          JSON.stringify(
            status < 300 ? { messageId: "<mock@test>" } : { code: "mock_error" }
          ),
          { status }
        );
      };
    }

    function tokenFromLastMail() {
      const last = mailRequests.at(-1);
      const match = /reset-password#token=([A-Za-z0-9_-]{43})/.exec(
        last.body.textContent
      );
      assert.ok(match, "mock mail should contain a reset link");
      return match[1];
    }

    async function createUser({ password = "OldPassw0rd!", google = false, status = "active" } = {}) {
      const email = `pwtest-${crypto.randomBytes(6).toString("hex")}@example.test`;

      const user = await models.User.create({
        full_name: "Pw Test",
        email,
        phone: null,
        password_hash: google ? null : await bcrypt.hash(password, 4),
        google_id: google ? `test-${crypto.randomBytes(8).toString("hex")}` : null,
        email_verified_at: google ? new Date() : null,
        role: "member",
        status,
      });

      createdIds.push(user.id);
      return user;
    }

    before(async () => {
      ({ env } = await import("../src/config/env.js"));

      if (!["localhost", "127.0.0.1"].includes(env.DB_HOST)) {
        throw new Error("Refusing to run: DB_HOST is not local");
      }

      svc = await import("../src/modules/auth/services/auth.service.js");
      models = await import("../src/models/index.js");
      jwt = (await import("jsonwebtoken")).default;
      bcrypt = (await import("bcryptjs")).default;
    });

    beforeEach(() => {
      MAIL_KEYS.forEach((k) => {
        savedEnv[k] = process.env[k];
      });

      Object.assign(process.env, {
        EMAIL_DELIVERY_ENABLED: "true",
        BREVO_API_KEY: "MOCK-KEY-NOT-REAL",
        MAIL_FROM_EMAIL: "no-reply@example.com",
        FRONTEND_URL: "http://localhost:5173",
      });

      mockProvider();
    });

    afterEach(() => {
      MAIL_KEYS.forEach((k) => {
        if (savedEnv[k] === undefined) delete process.env[k];
        else process.env[k] = savedEnv[k];
      });

      globalThis.fetch = realFetch;
    });

    after(async () => {
      if (models) {
        if (createdIds.length) {
          await models.User.destroy({ where: { id: createdIds } });
        }
        await models.sequelize.close();
      }
    });

    it("forgot-password returns 503 when email is not configured", async () => {
      process.env.EMAIL_DELIVERY_ENABLED = "false";
      const user = await createUser();

      await assert.rejects(svc.forgotPassword({ email: user.email }), (err) => {
        assert.equal(statusOf(err), 503);
        return true;
      });

      assert.equal(mailRequests.length, 0);
      assert.equal((await fresh(user.id)).password_reset_token_hash, null);
    });

    it("unknown and suspended accounts get no email", async () => {
      await svc.forgotPassword({ email: "nobody-here@example.test" });

      const suspended = await createUser({ status: "suspended" });
      await svc.forgotPassword({ email: suspended.email });

      assert.equal(mailRequests.length, 0);
      assert.equal((await fresh(suspended.id)).password_reset_token_hash, null);
    });

    it("stores only a hash, expires in 30 minutes, and honours the cooldown", async () => {
      const user = await createUser();

      await svc.forgotPassword({ email: user.email });

      assert.equal(mailRequests.length, 1);
      assert.match(mailRequests[0].body.subject, /Reset/);

      const token = tokenFromLastMail();
      const row = await fresh(user.id);

      assert.equal(row.password_reset_token_hash, sha256(token));
      assert.notEqual(row.password_reset_token_hash, token);

      const minutes = (new Date(row.password_reset_expires_at) - Date.now()) / 60000;
      assert.ok(minutes > 29 && minutes <= 30.1, `expiry was ${minutes} min`);

      await svc.forgotPassword({ email: user.email });
      assert.equal(mailRequests.length, 1, "cooldown should block a second email");
      assert.equal((await fresh(user.id)).password_reset_token_hash, sha256(token));
    });

    it("a new request invalidates the previous token", async () => {
      const user = await createUser();

      await svc.forgotPassword({ email: user.email });
      const first = tokenFromLastMail();

      // Pretend the first email was sent 10 minutes ago.
      await models.User.update(
        { password_reset_expires_at: new Date(Date.now() + 20 * 60 * 1000) },
        { where: { id: user.id } }
      );

      await svc.forgotPassword({ email: user.email });
      const second = tokenFromLastMail();

      assert.notEqual(first, second);

      await assert.rejects(svc.validateResetToken({ token: first }), (err) => {
        assert.equal(statusOf(err), 400);
        return true;
      });

      assert.deepEqual(await svc.validateResetToken({ token: second }), {
        valid: true,
        purpose: "reset",
      });
    });

    it("reset: sets the password, verifies the email, is single-use and revokes old sessions", async () => {
      const user = await createUser();
      const oldSession = await svc.login({
        email: user.email,
        password: "OldPassw0rd!",
      });

      await svc.forgotPassword({ email: user.email });
      const token = tokenFromLastMail();

      await sleep(1100); // so the old token's iat is in an earlier second

      await svc.resetPassword({ token, password: "BrandNewPass1" });

      const row = await fresh(user.id);
      assert.equal(row.password_reset_token_hash, null);
      assert.equal(row.password_reset_expires_at, null);
      assert.ok(row.email_verified_at, "email should now be verified");
      assert.ok(row.password_changed_at);

      // Single-use
      await assert.rejects(
        svc.resetPassword({ token, password: "AnotherPass2" }),
        (err) => statusOf(err) === 400
      );

      // New password works, old one does not
      await svc.login({ email: user.email, password: "BrandNewPass1" });
      await assert.rejects(
        svc.login({ email: user.email, password: "OldPassw0rd!" }),
        (err) => statusOf(err) === 401
      );

      // Old session is revoked
      await assert.rejects(
        svc.refresh(oldSession.refreshToken),
        (err) => statusOf(err) === 401
      );

      // A confirmation notice was attempted through the MOCK provider
      assert.ok(mailRequests.some((m) => /changed/i.test(m.body.subject)));
    });

    it("expired and malformed tokens are rejected", async () => {
      const user = await createUser();

      await svc.forgotPassword({ email: user.email });
      const token = tokenFromLastMail();

      await models.User.update(
        { password_reset_expires_at: new Date(Date.now() - 1000) },
        { where: { id: user.id } }
      );

      await assert.rejects(
        svc.resetPassword({ token, password: "BrandNewPass1" }),
        (err) => statusOf(err) === 400
      );

      await assert.rejects(
        svc.validateResetToken({ token: "short" }),
        (err) => statusOf(err) === 400
      );
    });

    it("provider failure returns 503, clears the token, and a retry works", async () => {
      const user = await createUser();

      mockProvider(500);

      await assert.rejects(
        svc.forgotPassword({ email: user.email }),
        (err) => statusOf(err) === 503
      );

      assert.equal((await fresh(user.id)).password_reset_token_hash, null);

      mockProvider(201);
      await svc.forgotPassword({ email: user.email });

      assert.equal(mailRequests.length, 1);
      assert.ok((await fresh(user.id)).password_reset_token_hash);
    });

    it("Google-only: forgot sends the Google email, link sets a password, Google id is kept", async () => {
      const user = await createUser({ google: true });

      await svc.forgotPassword({ email: user.email });
      assert.match(mailRequests.at(-1).body.subject, /Google/);

      const token = tokenFromLastMail();

      assert.deepEqual(await svc.validateResetToken({ token }), {
        valid: true,
        purpose: "set",
      });

      await svc.resetPassword({ token, password: "GoogleUserPass1" });

      const row = await fresh(user.id);
      assert.ok(row.password_hash);
      assert.equal(row.google_id, user.google_id);

      const login = await svc.login({ email: user.email, password: "GoogleUserPass1" });
      assert.equal(login.user.has_password, true);
    });

    it("Google-only: request-setup rules (password accounts refused, cooldown, mail)", async () => {
      const withPassword = await createUser();

      await assert.rejects(
        svc.requestPasswordSetup(withPassword.id),
        (err) => statusOf(err) === 400
      );

      const googleUser = await createUser({ google: true });

      await svc.requestPasswordSetup(googleUser.id);
      assert.match(mailRequests.at(-1).body.subject, /Set a password/);

      await assert.rejects(
        svc.requestPasswordSetup(googleUser.id),
        (err) => statusOf(err) === 429
      );

      process.env.EMAIL_DELIVERY_ENABLED = "false";
      const another = await createUser({ google: true });

      await assert.rejects(
        svc.requestPasswordSetup(another.id),
        (err) => statusOf(err) === 503
      );
    });

    it("change password: wrong current is 400, success rotates tokens and revokes old ones", async () => {
      const user = await createUser();
      const oldSession = await svc.login({
        email: user.email,
        password: "OldPassw0rd!",
      });

      await assert.rejects(
        svc.changePassword(user.id, {
          currentPassword: "wrong-password",
          newPassword: "NewPassw0rd!2",
        }),
        (err) => statusOf(err) === 400
      );

      await assert.rejects(
        svc.changePassword(user.id, {
          currentPassword: "OldPassw0rd!",
          newPassword: "OldPassw0rd!",
        }),
        (err) => statusOf(err) === 400
      );

      await sleep(1100);

      const result = await svc.changePassword(user.id, {
        currentPassword: "OldPassw0rd!",
        newPassword: "NewPassw0rd!2",
      });

      assert.equal(result.user.role, "member");
      assert.ok(result.accessToken && result.refreshToken);

      // New tokens still work, the pre-change session does not
      await svc.refresh(result.refreshToken);
      await assert.rejects(
        svc.refresh(oldSession.refreshToken),
        (err) => statusOf(err) === 401
      );

      await svc.login({ email: user.email, password: "NewPassw0rd!2" });
    });

    it("change password is refused for Google-only accounts", async () => {
      const user = await createUser({ google: true });

      await assert.rejects(
        svc.changePassword(user.id, {
          currentPassword: "anything-at-all",
          newPassword: "NewPassw0rd!2",
        }),
        (err) => statusOf(err) === 400
      );
    });

    it("tokens carry the same claims as before (role and type preserved)", async () => {
      const user = await createUser();
      const session = await svc.login({ email: user.email, password: "OldPassw0rd!" });

      const payload = jwt.verify(session.accessToken, env.JWT_ACCESS_SECRET);
      assert.equal(payload.type, "access");
      assert.equal(payload.role, "member");
      assert.equal(payload.sub, String(user.id));
    });
  }
);