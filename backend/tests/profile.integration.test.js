// Integration tests for Stage 3 (profile, phone, masked bank summary).
//
// - Runs ONLY when RUN_DB_TESTS=1, and only against a LOCAL database
//   (DB_HOST must be localhost or 127.0.0.1).
// - It starts your real Express app on a random local port and talks to it with
//   real HTTP requests, so authentication middleware and validation are
//   exercised for real.
// - It creates throwaway users (@example.test) and deletes them afterwards.
// - No email is involved. Nothing here touches Brevo.

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { once } from "node:events";

const RUN = process.env.RUN_DB_TESTS === "1";

describe(
  "profile, phone and bank summary (local DB, real HTTP)",
  { skip: RUN ? false : "set RUN_DB_TESTS=1 to run against your LOCAL database" },
  () => {
    let env;
    let models;
    let svc;
    let server;
    let base;

    const createdIds = [];

    async function call(path, { method = "GET", token, body } = {}) {
      const response = await fetch(`${base}${path}`, {
        method,
        headers: {
          ...(body !== undefined ? { "content-type": "application/json" } : {}),
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });

      let json = null;
      const text = await response.text();

      try {
        json = JSON.parse(text);
      } catch {
        /* non-JSON body */
      }

      return { status: response.status, json, text };
    }

    const fresh = (id) => models.User.unscoped().findByPk(id);

    async function createUser(overrides = {}) {
      const email = `prof-${crypto.randomBytes(6).toString("hex")}@example.test`;

      const user = await models.User.create({
        full_name: "Profile Tester",
        email,
        phone: null,
        // Real login is needed below, so store a real (low-cost) hash.
        password_hash: await (await import("bcryptjs")).default.hash("TestPassw0rd!", 4),
        role: "member",
        status: "active",
        ...overrides,
      });

      createdIds.push(user.id);

      const session = await svc.login({ email, password: "TestPassw0rd!" });

      return { user, token: session.accessToken, email };
    }

    before(async () => {
      ({ env } = await import("../src/config/env.js"));

      if (!["localhost", "127.0.0.1"].includes(env.DB_HOST)) {
        throw new Error("Refusing to run: DB_HOST is not local");
      }

      models = await import("../src/models/index.js");
      svc = await import("../src/modules/auth/services/auth.service.js");

      const { default: app } = await import("../src/app.js");

      server = app.listen(0, "127.0.0.1");
      await once(server, "listening");

      base = `http://127.0.0.1:${server.address().port}${env.API_PREFIX}/auth`;
    });

    after(async () => {
      if (server) {
        server.closeAllConnections?.();
        await new Promise((resolve) => server.close(resolve));
      }

      if (models) {
        if (createdIds.length) {
          await models.User.destroy({ where: { id: createdIds } });
        }
        await models.sequelize.close();
      }
    });

    // ----------------------------------------------------------- profile read
    it("rejects unauthenticated profile requests", async () => {
      assert.equal((await call("/me/profile")).status, 401);
      assert.equal(
        (await call("/me/profile", { method: "PATCH", body: { full_name: "No Auth" } })).status,
        401
      );
      assert.equal(
        (await call("/me/phone", { method: "PATCH", body: { phone: "08012345678" } })).status,
        401
      );
    });

    it("returns the user's own profile without any secret", async () => {
      const { user, token } = await createUser({
        bank_name: "Test Bank",
        account_name: "Profile Tester",
        account_number: "0123456789",
      });

      const row = await fresh(user.id);
      const res = await call("/me/profile", { token });

      assert.equal(res.status, 200);
      assert.equal(res.json.success, true);
      assert.equal(res.json.data.user.id, user.id);
      assert.equal(res.json.data.user.role, "member");
      assert.equal(res.json.data.user.status, "active");
      assert.ok(res.json.data.user.created_at, "account creation date is returned");
      assert.equal(res.json.data.security.has_password, true);
      assert.equal(res.json.data.security.google_linked, false);

      // No secrets anywhere in the response
      for (const forbidden of [
        "password_hash",
        "google_id",
        "password_reset",
        row.password_hash,
        "0123456789",
      ]) {
        assert.ok(!res.text.includes(forbidden), `response leaked ${forbidden}`);
      }

      // Bank details are masked
      assert.equal(res.json.data.bank.bank_name, "Test Bank");
      assert.equal(res.json.data.bank.account_number_masked, "******6789");
      assert.equal(res.json.data.bank.has_details, true);
      assert.equal(res.json.data.bank.has_open_payout, false);
    });

    it("existing /me endpoint still works and has not gained secrets", async () => {
      const { user, token } = await createUser();
      const res = await call("/me", { token });

      assert.equal(res.status, 200);
      assert.equal(res.json.data.user.id, user.id);
      assert.ok(!res.text.includes("password_hash"));
    });

    // -------------------------------------------------------------- full name
    it("updates the full name, trimmed and collapsed", async () => {
      const { user, token } = await createUser();

      const res = await call("/me/profile", {
        method: "PATCH",
        token,
        body: { full_name: "   Ada    Lovelace  " },
      });

      assert.equal(res.status, 200);
      assert.equal(res.json.data.user.full_name, "Ada Lovelace");
      assert.equal((await fresh(user.id)).full_name, "Ada Lovelace");

      // The change is visible on the next read
      const again = await call("/me/profile", { token });
      assert.equal(again.json.data.user.full_name, "Ada Lovelace");
    });

    it("rejects empty and invalid names without changing anything", async () => {
      const { user, token } = await createUser();

      for (const bad of ["", "   ", "A", "12345", "x".repeat(151), "<script>"]) {
        const res = await call("/me/profile", {
          method: "PATCH",
          token,
          body: { full_name: bad },
        });

        assert.equal(res.status, 400, JSON.stringify(bad));
      }

      assert.equal((await fresh(user.id)).full_name, "Profile Tester");
    });

    // ---------------------------------------------------- protected fields
    it("cannot change role, status, email or other protected fields", async () => {
      const { user, token, email } = await createUser();

      const attempts = [
        { role: "admin" },
        { role: "super_admin" },
        { status: "suspended" },
        { email: "someone-else@example.test" },
        { password_hash: "x" },
        { google_id: "123" },
        { id: 1 },
        { bank_name: "Injected" },
        { full_name: "Sneaky Name", role: "admin" },
      ];

      for (const body of attempts) {
        const res = await call("/me/profile", { method: "PATCH", token, body });
        assert.equal(res.status, 400, JSON.stringify(body));
      }

      const row = await fresh(user.id);
      assert.equal(row.role, "member");
      assert.equal(row.status, "active");
      assert.equal(row.email, email);
      assert.equal(row.full_name, "Profile Tester", "name must not change when a protected field is sent");
      assert.equal(row.bank_name, null);
      assert.equal(row.google_id, null);

      // Same rule on the legacy phone endpoint
      const phoneRes = await call("/me/phone", {
        method: "PATCH",
        token,
       body: { phone: "080123456789", role: "admin" },
      });
      assert.equal(phoneRes.status, 400, "extra keys are rejected on the legacy phone endpoint");
assert.equal((await fresh(user.id)).role, "member");
    });

    it("an empty request is rejected", async () => {
      const { token } = await createUser();

      assert.equal((await call("/me/profile", { method: "PATCH", token, body: {} })).status, 400);
    });

    it("one user cannot change another user's profile", async () => {
      const a = await createUser({ full_name: "User A" });
      const b = await createUser({ full_name: "User B", phone: "+2348099990001" });

      // The API has no way to name another user: ids in the body are rejected.
      const res = await call("/me/profile", {
        method: "PATCH",
        token: a.token,
        body: { full_name: "Hijacked", id: b.user.id },
      });
      assert.equal(res.status, 400);

      await call("/me/profile", {
        method: "PATCH",
        token: a.token,
        body: { full_name: "User A Renamed", phone: "08012340001" },
      });

      const rowB = await fresh(b.user.id);
      assert.equal(rowB.full_name, "User B");
      assert.equal(rowB.phone, "+2348099990001");
    });

    it("a suspended account cannot use the profile endpoints", async () => {
      const { user, token } = await createUser();

      await models.User.update({ status: "suspended" }, { where: { id: user.id } });

      assert.equal((await call("/me/profile", { token })).status, 401);
      assert.equal(
        (await call("/me/profile", { method: "PATCH", token, body: { full_name: "Still Me" } })).status,
        401
      );
    });

    // ------------------------------------------------------------------ phone
    it("adds a phone number to an account without one, normalised", async () => {
      const { user, token } = await createUser();

      const res = await call("/me/profile", {
        method: "PATCH",
        token,
       body: { phone: "0801 234 5679" },
      });

      assert.equal(res.status, 200);
      assert.equal(res.json.data.user.phone, "+2348012345679");
assert.equal((await fresh(user.id)).phone, "+2348012345679");
    });

    it("updates an existing phone number, including international formats", async () => {
      const { user, token } = await createUser({ phone: "+2348012345600" });

      for (const [input, stored] of [
        ["09012345601", "+2349012345601"],
        ["2347012345602", "+2347012345602"],
        ["+2348112345603", "+2348112345603"],
        ["+14155550123", "+14155550123"],
      ]) {
        const res = await call("/me/profile", { method: "PATCH", token, body: { phone: input } });
        assert.equal(res.status, 200, input);
        assert.equal((await fresh(user.id)).phone, stored, input);
      }
    });

    it("rejects invalid and empty phone numbers and keeps the old one", async () => {
      const { user, token } = await createUser({ phone: "+2348012345610" });

      for (const bad of ["", "abc", "0801234567", "06012345678", "+2341234567890"]) {
        const res = await call("/me/profile", { method: "PATCH", token, body: { phone: bad } });
        assert.equal(res.status, 400, JSON.stringify(bad));
      }

      assert.equal((await fresh(user.id)).phone, "+2348012345610");
    });

    it("rejects a phone number already used by someone else, in any stored format", async () => {
      const owner = await createUser({ phone: "+2348012345620" });
      const legacy = await createUser({ phone: "08012345621" }); // saved before normalisation
      const mover = await createUser({ phone: "+2348012345622" });

      for (const input of ["08012345620", "+2348012345620", "2348012345620", "08012345621", "+2348012345621"]) {
        const res = await call("/me/profile", { method: "PATCH", token: mover.token, body: { phone: input } });
        assert.equal(res.status, 409, input);
        assert.match(res.json.message, /already registered/);
      }

      // Nobody was overwritten
      assert.equal((await fresh(owner.user.id)).phone, "+2348012345620");
      assert.equal((await fresh(legacy.user.id)).phone, "08012345621");
      assert.equal((await fresh(mover.user.id)).phone, "+2348012345622");
    });

    it("lets a user re-save their own number in another format", async () => {
      const { user, token } = await createUser({ phone: "08012345630" }); // legacy format

      const res = await call("/me/profile", { method: "PATCH", token, body: { phone: "+2348012345630" } });

      assert.equal(res.status, 200);
      assert.equal((await fresh(user.id)).phone, "+2348012345630");
    });

    it("the legacy /me/phone endpoint (used by onboarding) still works", async () => {
      const { user, token } = await createUser();

      const res = await call("/me/phone", { method: "PATCH", token, body: { phone: "07012345640" } });

      assert.equal(res.status, 200);
      assert.equal(res.json.data.user.phone, "+2347012345640");
      assert.equal((await fresh(user.id)).phone, "+2347012345640");
    });

    it("the database unique index backs up the application check", async () => {
      const a = await createUser({ phone: "+2348012345650" });
      const b = await createUser();

      await assert.rejects(
        models.User.update({ phone: "+2348012345650" }, { where: { id: b.user.id } }),
        (err) => err.name === "SequelizeUniqueConstraintError"
      );

      assert.equal((await fresh(a.user.id)).phone, "+2348012345650");
    });

    // ------------------------------------------------------ registration phone
    it("registration stores a normalised phone and rejects duplicates in any format", async () => {
      const email = `reg-${crypto.randomBytes(5).toString("hex")}@example.test`;

      const created = await svc.register({
        full_name: "Reg Tester",
        email,
        phone: "0804 123 4660",
        password: "TestPassw0rd!",
      });

      createdIds.push(created.user.id);
      assert.equal(created.user.phone, "+2348041234660");

      for (const phone of ["08041234660", "+2348041234660"]) {
        await assert.rejects(
          svc.register({
            full_name: "Dup Tester",
            email: `dup-${crypto.randomBytes(5).toString("hex")}@example.test`,
            phone,
            password: "TestPassw0rd!",
          }),
          (err) => (err?.statusCode ?? err?.status) === 409,
          phone
        );
      }

      await assert.rejects(
        svc.register({
          full_name: "Bad Phone",
          email: `bad-${crypto.randomBytes(5).toString("hex")}@example.test`,
          phone: "not-a-phone",
          password: "TestPassw0rd!",
        }),
        (err) => (err?.statusCode ?? err?.status) === 400
      );

      // Phone stays optional at registration
      const noPhone = await svc.register({
        full_name: "No Phone",
        email: `nop-${crypto.randomBytes(5).toString("hex")}@example.test`,
        phone: "",
        password: "TestPassw0rd!",
      });
      createdIds.push(noPhone.user.id);
      assert.equal(noPhone.user.phone, null);
    });

    // ----------------------------------------------------------- regressions
    it("email/password login and token refresh still work after profile changes", async () => {
      const { email, token } = await createUser();

      await call("/me/profile", { method: "PATCH", token, body: { full_name: "Renamed User" } });

      const session = await svc.login({ email, password: "TestPassw0rd!" });
      assert.equal(session.user.full_name, "Renamed User");
      assert.equal(session.user.role, "member");

      const refreshed = await svc.refresh(session.refreshToken);
      assert.equal(refreshed.user.email, email);

      // The existing access token still works: profile changes do not revoke sessions
      assert.equal((await call("/me", { token })).status, 200);
    });
  }
);