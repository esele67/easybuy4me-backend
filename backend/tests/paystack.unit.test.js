// Unit tests that need no database: webhook signature checks and the receipt PDF.

import "../test-support/env.setup.js";

import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { env } from "../src/config/env.js";
import { isValidSignature } from "../src/modules/contributions/services/paystack.service.js";
import { buildReceiptPdf } from "../src/modules/contributions/services/receipt-pdf.service.js";

const sign = (raw, key = env.PAYSTACK_SECRET_KEY) =>
  crypto.createHmac("sha512", key).update(raw).digest("hex");

test("accepts the exact raw body with a valid signature", () => {
  const raw = Buffer.from('{"event":"charge.success","data":{"reference":"R1"}}');
  assert.equal(isValidSignature(raw, sign(raw)), true);
});

test("rejects a body that was changed after signing", () => {
  const raw = Buffer.from('{"event":"charge.success","data":{"amount":100}}');
  const tampered = Buffer.from('{"event":"charge.success","data":{"amount":999}}');
  assert.equal(isValidSignature(tampered, sign(raw)), false);
});

test("rejects a signature made with a different key", () => {
  const raw = Buffer.from('{"event":"charge.success"}');
  assert.equal(isValidSignature(raw, sign(raw, "sk_test_someone_else")), false);
});

test("rejects a missing signature and a body that is not the raw buffer", () => {
  const raw = Buffer.from('{"event":"charge.success"}');

  assert.equal(isValidSignature(raw, undefined), false);
  assert.equal(isValidSignature(raw, ""), false);
  assert.equal(isValidSignature(JSON.parse(raw.toString()), sign(raw)), false);
});

test("a signature over the raw bytes does not match re-serialised JSON", () => {
  const raw = Buffer.from('{ "event": "charge.success", "data": { "reference": "R1" } }');
  const reserialised = Buffer.from(JSON.stringify(JSON.parse(raw.toString())));

  assert.equal(isValidSignature(raw, sign(raw)), true);
  assert.equal(isValidSignature(reserialised, sign(raw)), false);
});

const receipt = {
  brand: "EasyBuy4Me",
  receipt_number: "RCT-2026-000042",
  issued_at: new Date("2026-12-20T18:00:00Z"),
  member_name: "Ada Member",
  member_email: "ada@example.test",
  group_name: "Rice Group",
  product_name: "Rice 50kg",
  units: 1,
  membership_reference: "GM-7",
  contribution_reference: "CONT-42",
  amount: "1500.00",
  currency: "NGN",
  paid_at: new Date("2026-12-20T17:55:00Z"),
  payment_method: "Paystack",
  payment_channel: "card",
  paystack_reference: "EB4M-ABCDEF0123456789ABCD",
  status: "Successful",
};

test("builds a real PDF from a verified receipt", async () => {
  const pdf = await buildReceiptPdf(receipt);

  assert.ok(Buffer.isBuffer(pdf));
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.ok(pdf.length > 1000);
});

test("builds a PDF even when optional details are missing", async () => {
  const pdf = await buildReceiptPdf({
    ...receipt,
    product_name: null,
    member_email: null,
    payment_channel: null,
    units: null,
  });

  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
});