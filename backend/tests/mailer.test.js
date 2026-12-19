// Unit tests for the mailer and templates.
// The email provider is MOCKED here (globalThis.fetch is replaced). Passing
// these tests does NOT prove that real email delivery works.

import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

import {
  getMailStatus,
  isMailConfigured,
  sendMail,
  buildResetLink,
  MailNotConfiguredError,
  MailDeliveryError,
} from "../src/utils/mailer.js";
import {
  passwordResetEmail,
  googlePasswordSetupEmail,
  passwordChangedEmail,
  escapeHtml,
} from "../src/utils/emailTemplates.js";

const KEYS = [
  "EMAIL_DELIVERY_ENABLED",
  "BREVO_API_KEY",
  "MAIL_FROM_EMAIL",
  "MAIL_FROM_NAME",
  "FRONTEND_URL",
  "NODE_ENV",
];

const realFetch = globalThis.fetch;
let saved;
let calls;

beforeEach(() => {
  saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  KEYS.forEach((k) => delete process.env[k]);
  calls = [];
  globalThis.fetch = async () => {
    throw new Error("fetch must not be called in this test");
  };
});

afterEach(() => {
  KEYS.forEach((k) => {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  });
  globalThis.fetch = realFetch;
});

function configure(overrides = {}) {
  Object.assign(process.env, {
    EMAIL_DELIVERY_ENABLED: "true",
    BREVO_API_KEY: "MOCK-KEY-NOT-REAL",
    MAIL_FROM_EMAIL: "no-reply@example.com",
    FRONTEND_URL: "https://app.example.com",
    ...overrides,
  });
}

function mockFetch(status, body) {
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify(body), { status });
  };
}

const mail = {
  to: "user@example.test",
  toName: "Test User",
  subject: "Subject",
  html: "<p>Hi</p>",
  text: "Hi",
};

test("not configured when delivery flag is off, and nothing is sent", async () => {
  assert.equal(isMailConfigured(), false);
  assert.equal(getMailStatus().reason, "delivery_disabled");
  await assert.rejects(sendMail(mail), MailNotConfiguredError);
  assert.equal(calls.length, 0);
});

test("flag on but API key missing is not configured", () => {
  configure({ BREVO_API_KEY: "" });
  assert.equal(getMailStatus().reason, "missing_api_key");
});

test("refuses Gmail, Yahoo, Vercel and Render senders even when enabled", async () => {
  for (const sender of [
    "me@gmail.com",
    "me@yahoo.com",
    "me@outlook.com",
    "me@myapp.vercel.app",
    "me@myapi.onrender.com",
  ]) {
    configure({ MAIL_FROM_EMAIL: sender });
    assert.equal(isMailConfigured(), false, sender);
    assert.equal(getMailStatus().reason, "unauthenticatable_sender_domain");
    await assert.rejects(sendMail(mail), MailNotConfiguredError);
  }

  assert.equal(calls.length, 0);
});

test("requires a valid sender and a valid FRONTEND_URL", () => {
  configure({ MAIL_FROM_EMAIL: "not-an-email" });
  assert.equal(getMailStatus().reason, "invalid_sender");

  configure({ MAIL_FROM_EMAIL: "no-reply@example.com", FRONTEND_URL: "" });
  assert.equal(getMailStatus().reason, "invalid_frontend_url");

  configure({ FRONTEND_URL: "not a url" });
  assert.equal(getMailStatus().reason, "invalid_frontend_url");
});

test("production requires an https FRONTEND_URL", () => {
  configure({ NODE_ENV: "production", FRONTEND_URL: "http://app.example.com" });
  assert.equal(getMailStatus().reason, "insecure_frontend_url");

  configure({ NODE_ENV: "production", FRONTEND_URL: "https://app.example.com" });
  assert.equal(isMailConfigured(), true);
});

test("MOCK: a 201 from the provider resolves with the message id", async () => {
  configure();
  mockFetch(201, { messageId: "<mock-id@test>" });

  const result = await sendMail(mail);

  assert.equal(result.messageId, "<mock-id@test>");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(calls[0].init.headers["api-key"], "MOCK-KEY-NOT-REAL");

  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(body.sender, {
    name: "EasyBuy4Me",
    email: "no-reply@example.com",
  });
  assert.deepEqual(body.to, [{ email: "user@example.test", name: "Test User" }]);
  assert.equal(body.subject, "Subject");
});

test("MOCK: provider rejection throws and never leaks the API key", async () => {
  configure();
  mockFetch(401, { code: "unauthorized", message: "Key not found" });

  await assert.rejects(sendMail(mail), (err) => {
    assert.ok(err instanceof MailDeliveryError);
    assert.equal(err.status, 401);
    assert.equal(err.code, "unauthorized");
    assert.ok(!JSON.stringify(err).includes("MOCK-KEY-NOT-REAL"));
    assert.ok(!String(err.message).includes("MOCK-KEY-NOT-REAL"));
    return true;
  });
});

test("MOCK: a network failure throws MailDeliveryError", async () => {
  configure();
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed");
  };

  await assert.rejects(sendMail(mail), (err) => {
    assert.ok(err instanceof MailDeliveryError);
    assert.equal(err.code, "network_error");
    return true;
  });
});

test("reset link carries the token in the URL fragment, not the query", () => {
  configure({ FRONTEND_URL: "https://app.example.com/" });

  const link = buildResetLink("abc_DEF-123");

  assert.equal(link, "https://app.example.com/reset-password#token=abc_DEF-123");
  assert.ok(!link.includes("?"));
});

test("templates escape HTML and include the link in html and text", () => {
  const link = "https://app.example.com/reset-password#token=abc";
  const evil = '<script>alert("x")</script>';

  for (const built of [
    passwordResetEmail({ name: evil, link }),
    googlePasswordSetupEmail({ name: evil, link, reason: "forgot" }),
    googlePasswordSetupEmail({ name: evil, link, reason: "set" }),
  ]) {
    assert.ok(!built.html.includes("<script>"));
    assert.ok(built.html.includes(link));
    assert.ok(built.text.includes(link));
    assert.ok(built.subject.length > 0);
  }

  for (const method of ["reset", "change", "set"]) {
    const built = passwordChangedEmail({ name: evil, method });
    assert.ok(!built.html.includes("<script>"));
    assert.ok(!built.text.includes("token="));
  }

  assert.equal(escapeHtml(`<&>"'`), "&lt;&amp;&gt;&quot;&#39;");
});

test("Google-only emails explain Google sign-in", () => {
  const link = "https://app.example.com/reset-password#token=abc";

  assert.match(
    googlePasswordSetupEmail({ name: "Ada", link, reason: "forgot" }).text,
    /signs in with Google/
  );
  assert.match(
    googlePasswordSetupEmail({ name: "Ada", link, reason: "set" }).subject,
    /Set a password/
  );
});