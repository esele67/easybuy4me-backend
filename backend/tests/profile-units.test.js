// Pure unit tests (no database, no network): phone normalisation, account
// number masking and the profile validation schema.

import { test } from "node:test";
import assert from "node:assert/strict";

import { normalizePhone, phoneVariants } from "../src/utils/phone.js";
import { maskAccountNumber } from "../src/utils/mask.js";
import { updateProfileSchema } from "../src/modules/auth/validators/auth.validator.js";

const statusOf = (err) => err?.statusCode ?? err?.status;

test("Nigerian formats all normalise to +234XXXXXXXXXX", () => {
  for (const input of [
    "08012345678",
    "0801 234 5678",
    "0801-234-5678",
    "2348012345678",
    "+2348012345678",
    "+234 801 234 5678",
    "002348012345678",
    "  08012345678  ",
  ]) {
    assert.equal(normalizePhone(input), "+2348012345678", input);
  }

  assert.equal(normalizePhone("07012345678"), "+2347012345678");
  assert.equal(normalizePhone("09012345678"), "+2349012345678");
  assert.equal(normalizePhone("08112345678"), "+2348112345678");
});

test("other international numbers are accepted in E.164 form", () => {
  assert.equal(normalizePhone("+14155550123"), "+14155550123");
  assert.equal(normalizePhone("+44 7700 900123"), "+447700900123");
  assert.equal(normalizePhone("0044 7700 900123"), "+447700900123");
});

test("invalid numbers are rejected with a 400", () => {
  for (const input of [
    "",
    "abc",
    "0801234567", // too short
    "080123456789", // too long
    "06012345678", // not a mobile prefix
    "+2341234567890", // +234 but not a mobile
    "+0123456789",
    "12345",
    "+1234567", // too short for E.164
    "+1234567890123456", // too long for E.164
    "08012345678x",
  ]) {
    assert.throws(
      () => normalizePhone(input),
      (err) => statusOf(err) === 400,
      input
    );
  }
});

test("phoneVariants covers every format a Nigerian number may be stored in", () => {
  assert.deepEqual(phoneVariants("+2348012345678"), [
    "+2348012345678",
    "08012345678",
    "2348012345678",
  ]);
  assert.deepEqual(phoneVariants("+14155550123"), ["+14155550123"]);
});

test("account numbers are masked to the last four digits", () => {
  assert.equal(maskAccountNumber("0123456789"), "******6789");
  assert.equal(maskAccountNumber("012 345 6789"), "******6789");
  assert.equal(maskAccountNumber("1234"), "****");
  assert.equal(maskAccountNumber("12"), "**");
  assert.equal(maskAccountNumber(""), null);
  assert.equal(maskAccountNumber(null), null);
  assert.ok(!maskAccountNumber("0123456789").includes("012345"));
});

test("profile schema trims and collapses names", () => {
  const parsed = updateProfileSchema.safeParse({
    full_name: "   Ada    Lovelace  ",
  });

  assert.equal(parsed.success, true);
  assert.equal(parsed.data.full_name, "Ada Lovelace");
});

test("profile schema accepts international and apostrophe names", () => {
  for (const name of ["Chukwuemeka Obi-Nwosu", "O'Brien", "Zoë Müller", "李 雷"]) {
    assert.equal(
      updateProfileSchema.safeParse({ full_name: name }).success,
      true,
      name
    );
  }
});

test("profile schema rejects empty, tiny, numeric, oversized and markup names", () => {
  for (const name of ["", "   ", "A", "12345", "   1 2   ", "x".repeat(151), "<script>", "Ada <b>"]) {
    assert.equal(
      updateProfileSchema.safeParse({ full_name: name }).success,
      false,
      JSON.stringify(name)
    );
  }
});

test("profile schema rejects protected and unknown fields", () => {
  for (const extra of [
    { role: "admin" },
    { status: "suspended" },
    { email: "x@y.com" },
    { password_hash: "x" },
    { google_id: "123" },
    { id: 5 },
    { accessToken: "abc" },
    { bank_name: "Hack Bank" },
  ]) {
    const parsed = updateProfileSchema.safeParse({
      full_name: "Ada Lovelace",
      ...extra,
    });

    assert.equal(parsed.success, false, JSON.stringify(extra));
    assert.ok(
      parsed.error.issues.some((i) => i.code === "unrecognized_keys"),
      JSON.stringify(extra)
    );
  }
});

test("profile schema needs at least one field and a non-empty phone", () => {
  assert.equal(updateProfileSchema.safeParse({}).success, false);
  assert.equal(updateProfileSchema.safeParse({ phone: "" }).success, false);
  assert.equal(updateProfileSchema.safeParse({ phone: "   " }).success, false);
  assert.equal(updateProfileSchema.safeParse(undefined).success, false);
  assert.equal(updateProfileSchema.safeParse({ phone: "08012345678" }).success, true);
});