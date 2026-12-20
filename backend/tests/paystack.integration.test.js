// Integration tests for the Paystack flow, run against a REAL database.
// Paystack's API is mocked (globalThis.fetch is replaced); nothing here talks
// to Paystack. These tests WIPE the database, so they only run when:
//   RUN_DB_TESTS=1  and  DB_NAME ends in "_test".

import "../test-support/env.setup.js";

import { describe, test, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const enabled =
  process.env.RUN_DB_TESTS === "1" && /_test$/.test(process.env.DB_NAME || "");

const skip = enabled
  ? false
  : "Set RUN_DB_TESTS=1 and point DB_NAME at a dedicated database whose name ends in _test (it is wiped).";

const realFetch = globalThis.fetch;

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

function createPaystackMock() {
  const sent = [];
  const outcomes = new Map();

  const handler = async (url, init = {}) => {
    const target = new URL(String(url));
    const method = init.method || "GET";

    if (method === "POST" && target.pathname === "/transaction/initialize") {
      const body = JSON.parse(init.body);
      sent.push(body);

      return json(200, {
        status: true,
        message: "Authorization URL created",
        data: {
          authorization_url: `https://checkout.paystack.test/${body.reference}`,
          access_code: "access_code_test",
          reference: body.reference,
        },
      });
    }

    if (method === "GET" && target.pathname.startsWith("/transaction/verify/")) {
      const reference = decodeURIComponent(target.pathname.split("/").pop());
      const tx = outcomes.get(reference);

      if (!tx) {
        return json(404, { status: false, message: "Transaction reference not found" });
      }

      return json(200, { status: true, message: "Verification successful", data: tx });
    }

    throw new Error(`Unexpected Paystack call: ${method} ${target.pathname}`);
  };

  const bodyFor = (reference) => {
    const body = sent.find((item) => item.reference === reference);
    assert.ok(body, `No initialize call was recorded for ${reference}`);
    return body;
  };

  return {
    handler,
    sent,
    // Simulates the customer having paid: Paystack now reports "success".
    pay(reference, overrides = {}) {
      const body = bodyFor(reference);
      outcomes.set(reference, {
        id: 4099260516,
        status: "success",
        reference,
        amount: body.amount,
        currency: "NGN",
        channel: "card",
        paid_at: new Date().toISOString(),
        gateway_response: "Successful",
        metadata: body.metadata,
        ...overrides,
      });
    },
    fail(reference, message = "Declined") {
      const body = bodyFor(reference);
      outcomes.set(reference, {
        id: 4099260517,
        status: "failed",
        reference,
        amount: body.amount,
        currency: "NGN",
        channel: "card",
        gateway_response: message,
        metadata: body.metadata,
      });
    },
  };
}

function fakeRes() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    sendStatus(code) {
      this.statusCode = code;
      return this;
    },
  };
}

describe("Paystack payments (database)", { skip }, () => {
  let models;
  let paymentService;
  let contributionService;
  let controller;
  let secretKey;
  let mock;
  let seq = 0;

  const { Contribution } = {
    get Contribution() {
      return models.Contribution;
    },
  };

  before(async () => {
    models = await import("../src/models/index.js");
    ({ env: { PAYSTACK_SECRET_KEY: secretKey } } = await import("../src/config/env.js"));
    paymentService = await import("../src/modules/contributions/services/payment.service.js");
    contributionService = await import("../src/modules/contributions/services/contribution.service.js");
    controller = await import("../src/modules/contributions/controllers/contribution.controller.js");
    // Loaded now so its table exists after sync.
    await import("../src/modules/notifications/services/notification.service.js");

    await models.sequelize.sync({ force: true });
  });

  after(async () => {
    await models?.sequelize?.close();
  });

  beforeEach(async () => {
    for (const name of [
      "Contribution",
      "WithdrawalRequest",
      "GroupMember",
      "PurchasingGroup",
      "Product",
      "User",
    ]) {
      await models[name].destroy({ where: {} });
    }

    mock = createPaystackMock();
    globalThis.fetch = mock.handler;
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  /* -------------------------------- helpers -------------------------------- */

  async function makeWorld({ amountDue = "5000.00" } = {}) {
    const n = ++seq;
    const { User, Product, PurchasingGroup, GroupMember } = models;

    const admin = await User.create({
      full_name: "Admin One",
      email: `admin${n}@example.test`,
      role: "admin",
    });
    const member = await User.create({
      full_name: "Ada Member",
      email: `ada${n}@example.test`,
      role: "member",
    });
    const stranger = await User.create({
      full_name: "Sam Stranger",
      email: `sam${n}@example.test`,
      role: "member",
    });
    const product = await Product.create({
      name: "Rice 50kg",
      unit: "bag",
      regular_price: "80000.00",
    });
    const group = await PurchasingGroup.create({
      name: "Rice Group",
      product_id: product.id,
      leader_id: admin.id,
      regular_price: "80000.00",
      bulk_price: "70000.00",
      target_quantity: 10,
      status: "open",
    });
    const membership = await GroupMember.create({
      group_id: group.id,
      user_id: member.id,
      full_name: "Ada Member",
      quantity: 1,
      amount_due: amountDue,
      status: "active",
    });

    return { admin, member, stranger, group, membership };
  }

  const start = (world, amount = "1500.00", extra = {}) =>
    paymentService.initiatePaystackPayment(
      world.membership.id,
      { amount, ...extra },
      world.member
    );

  const reload = (id) => models.Contribution.findByPk(id);

  const confirmedList = async () =>
    (await contributionService.listApprovedContributions({ page: 1, limit: 50 }))
      .contributions;

  const sign = (raw) =>
    crypto.createHmac("sha512", secretKey).update(raw).digest("hex");

  async function deliverWebhook(event, { signature, raw } = {}) {
    const body = Buffer.from(raw ?? JSON.stringify(event));
    const headers = {
      "x-paystack-signature": signature === undefined ? sign(body) : signature,
    };
    const res = fakeRes();

    await controller.paystackWebhook(
      { body, get: (name) => headers[name.toLowerCase()] },
      res
    );

    return res;
  }

  const chargeSuccess = (reference) => ({
    event: "charge.success",
    data: { reference },
  });

  /* ------------------------ starting a payment ------------------------ */

  test("clicking Pay creates a pending record and confirms nothing", async () => {
    const w = await makeWorld();
    const started = await start(w);

    assert.match(started.reference, /^EB4M-[0-9A-F]{20}$/);
    assert.equal(
      started.authorization_url,
      `https://checkout.paystack.test/${started.reference}`
    );

    const row = await reload(started.contribution.id);

    assert.equal(row.status, "pending");
    assert.equal(row.method, "paystack");
    assert.equal(row.amount, "1500.00");
    assert.equal(row.receipt_number, null);
    assert.equal(row.receipt_generated_at, null);
    assert.equal(row.verified_at, null);

    assert.equal(mock.sent.length, 1);
    assert.equal(mock.sent[0].amount, 150000); // kobo
    assert.equal(mock.sent[0].currency, "NGN");
    assert.equal(mock.sent[0].email, w.member.email);

    assert.equal((await confirmedList()).length, 0);

    await assert.rejects(
      paymentService.getReceipt(row.id, w.member),
      /only available after Paystack/
    );
  });

  test("a payment above the outstanding amount is refused before Paystack is called", async () => {
    const w = await makeWorld({ amountDue: "5000.00" });

    await assert.rejects(start(w, "5000.01"), /outstanding amount/);
    assert.equal(mock.sent.length, 0);
  });

  test("another member cannot start a payment on this membership", async () => {
    const w = await makeWorld();

    await assert.rejects(
      paymentService.initiatePaystackPayment(
        w.membership.id,
        { amount: "1000.00" },
        w.stranger
      ),
      /membership was not found/
    );
  });

  test("the same idempotency key returns the same payment and calls Paystack once", async () => {
    const w = await makeWorld();

    const first = await start(w, "1000.00", { idempotency_key: "key-1" });
    const second = await start(w, "1000.00", { idempotency_key: "key-1" });

    assert.equal(first.reference, second.reference);
    assert.equal(mock.sent.length, 1);
    assert.equal(await models.Contribution.count(), 1);
  });

  /* ------------------------- verification rules ------------------------- */

  test("returning from checkout without a confirmed payment stays pending", async () => {
    const w = await makeWorld();
    const started = await start(w);

    const result = await paymentService.getPaystackPaymentStatus(
      started.reference,
      w.member
    );

    assert.equal(result.status, "pending");
    assert.equal(result.receipt_ready, false);
    assert.equal((await confirmedList()).length, 0);
  });

  test("only a payment Paystack reports as successful becomes confirmed, with a receipt", async () => {
    const w = await makeWorld();
    const started = await start(w);

    mock.pay(started.reference);

    const outcome = await paymentService.processPaystackReference(started.reference);
    assert.equal(outcome.status, "confirmed");

    const row = await reload(started.contribution.id);

    assert.equal(row.status, "confirmed");
    assert.equal(row.verified_by, null);
    assert.ok(row.verified_at);
    assert.ok(row.paid_at);
    assert.equal(row.paystack_channel, "card");
    assert.equal(row.paystack_transaction_id, "4099260516");
    assert.match(row.receipt_number, /^RCT-\d{4}-\d{6}$/);
    assert.ok(row.receipt_generated_at);

    assert.equal((await confirmedList()).length, 1);

    const status = await paymentService.getPaystackPaymentStatus(
      started.reference,
      w.member
    );
    assert.equal(status.status, "confirmed");
    assert.equal(status.receipt_ready, true);
  });

  test("the status endpoint only answers for the payment's owner", async () => {
    const w = await makeWorld();
    const started = await start(w);

    await assert.rejects(
      paymentService.getPaystackPaymentStatus(started.reference, w.stranger),
      /Payment not found/
    );
  });

  /* ------------------------------ webhooks ------------------------------ */

  test("a webhook with a bad or missing signature is rejected and changes nothing", async () => {
    const w = await makeWorld();
    const started = await start(w);

    mock.pay(started.reference); // even though Paystack really says paid

    const bad = await deliverWebhook(chargeSuccess(started.reference), {
      signature: "not-a-real-signature",
    });
    const missing = await deliverWebhook(chargeSuccess(started.reference), {
      signature: null,
    });

    assert.equal(bad.statusCode, 401);
    assert.equal(missing.statusCode, 401);
    assert.equal((await reload(started.contribution.id)).status, "pending");
  });

  test("a webhook cannot confirm a payment by claiming success: Paystack is asked", async () => {
    const w = await makeWorld();
    const started = await start(w);

    // Validly signed, and the body claims success, but Paystack has no payment.
    const res = await deliverWebhook({
      event: "charge.success",
      data: { reference: started.reference, status: "success", amount: 150000 },
    });

    assert.equal(res.statusCode, 200);
    assert.equal((await reload(started.contribution.id)).status, "pending");
    assert.equal((await confirmedList()).length, 0);
  });

  test("a valid webhook for a paid transaction confirms it and creates the receipt", async () => {
    const w = await makeWorld();
    const started = await start(w);

    mock.pay(started.reference);

    const res = await deliverWebhook(chargeSuccess(started.reference));
    assert.equal(res.statusCode, 200);

    const row = await reload(started.contribution.id);
    assert.equal(row.status, "confirmed");
    assert.ok(row.receipt_number);
  });

  test("webhooks for other events and unknown references are acknowledged and ignored", async () => {
    const w = await makeWorld();
    const started = await start(w);

    const other = await deliverWebhook({
      event: "transfer.success",
      data: { reference: started.reference },
    });
    const unknown = await deliverWebhook(chargeSuccess("EB4M-DOESNOTEXIST000000"));

    assert.equal(other.statusCode, 200);
    assert.equal(unknown.statusCode, 200);
    assert.equal((await reload(started.contribution.id)).status, "pending");
  });

  test("duplicate and simultaneous deliveries confirm the payment only once", async () => {
    const w = await makeWorld();
    const started = await start(w);

    mock.pay(started.reference);

    await deliverWebhook(chargeSuccess(started.reference));
    const first = await reload(started.contribution.id);

    await deliverWebhook(chargeSuccess(started.reference));
    await Promise.all([
      deliverWebhook(chargeSuccess(started.reference)),
      paymentService.processPaystackReference(started.reference),
      paymentService.processPaystackReference(started.reference),
    ]);

    const after = await reload(started.contribution.id);
    const confirmed = await models.Contribution.findAll({
      where: { group_member_id: w.membership.id, type: "payment", status: "confirmed" },
    });

    assert.equal(confirmed.length, 1);
    assert.equal(after.receipt_number, first.receipt_number);
    assert.equal(after.verified_at.getTime(), first.verified_at.getTime());
  });

  /* ---------------------- failed, abandoned, mismatch ---------------------- */

  test("a failed transaction is never counted and releases the balance", async () => {
    const w = await makeWorld({ amountDue: "5000.00" });
    const started = await start(w, "5000.00");

    mock.fail(started.reference, "Insufficient funds");

    const outcome = await paymentService.processPaystackReference(started.reference);
    assert.equal(outcome.status, "failed");

    const row = await reload(started.contribution.id);
    assert.equal(row.status, "failed");
    assert.equal(row.gateway_response, "Insufficient funds");
    assert.equal(row.receipt_number, null);

    assert.equal((await confirmedList()).length, 0);

    const failedList = await contributionService.listPaystackTransactions({
      page: 1,
      limit: 20,
      status: "failed",
    });
    assert.equal(failedList.contributions.length, 1);

    // The full amount is available again.
    const retry = await start(w, "5000.00");
    assert.notEqual(retry.reference, started.reference);
  });

  for (const [name, overrides, pattern] of [
    ["the amount", { amount: 100000 }, /Amount mismatch/],
    ["the currency", { currency: "USD" }, /Unexpected currency/],
    [
      "the membership",
      { metadata: { contribution_id: 999999, membership_id: 999999 } },
      /does not belong/,
    ],
  ]) {
    test(`a successful transaction with the wrong ${name} is not applied`, async () => {
      const w = await makeWorld();
      const started = await start(w, "1500.00");

      mock.pay(started.reference, overrides);

      const outcome = await paymentService.processPaystackReference(started.reference);
      assert.equal(outcome.status, "failed");

      const row = await reload(started.contribution.id);

      assert.equal(row.status, "failed");
      assert.match(row.rejection_reason, pattern);
      assert.equal(row.receipt_number, null);
      assert.equal((await confirmedList()).length, 0);
    });
  }

  test("an abandoned checkout expires and stops reserving the balance", async () => {
    const w = await makeWorld({ amountDue: "5000.00" });
    const started = await start(w, "5000.00");

    await models.Contribution.update(
      { expires_at: new Date(Date.now() - 60_000) },
      { where: { id: started.contribution.id } }
    );

    const expired = await paymentService.expireStalePaystackPayments();
    assert.equal(expired, 1);
    assert.equal((await reload(started.contribution.id)).status, "abandoned");

    await start(w, "5000.00"); // the full balance is free again
  });

  test("an expired checkout that was actually paid is confirmed, not abandoned", async () => {
    const w = await makeWorld();
    const started = await start(w);

    await models.Contribution.update(
      { expires_at: new Date(Date.now() - 60_000) },
      { where: { id: started.contribution.id } }
    );
    mock.pay(started.reference);

    await paymentService.expireStalePaystackPayments();

    assert.equal((await reload(started.contribution.id)).status, "confirmed");
  });

  test("cancelling abandons an unpaid payment but confirms one that was paid", async () => {
    const w = await makeWorld();

    const unpaid = await start(w, "1000.00");
    const cancelled = await paymentService.cancelPaystackPayment(
      unpaid.contribution.id,
      w.member
    );
    assert.equal(cancelled.status, "abandoned");

    const paid = await start(w, "1000.00");
    mock.pay(paid.reference);
    const result = await paymentService.cancelPaystackPayment(
      paid.contribution.id,
      w.member
    );
    assert.equal(result.status, "confirmed");

    await assert.rejects(
      paymentService.cancelPaystackPayment(paid.contribution.id, w.stranger),
      /Payment not found/
    );
  });

  /* -------------------------------- receipts -------------------------------- */

  test("the receipt is built from the verified transaction and is private", async () => {
    const w = await makeWorld();
    const started = await start(w, "1500.00");

    mock.pay(started.reference);
    await paymentService.processPaystackReference(started.reference);

    const receipt = await paymentService.getReceipt(started.contribution.id, w.member);

    assert.match(receipt.receipt_number, /^RCT-\d{4}-\d{6}$/);
    assert.equal(receipt.amount, "1500.00");
    assert.equal(receipt.currency, "NGN");
    assert.equal(receipt.status, "Successful");
    assert.equal(receipt.payment_method, "Paystack");
    assert.equal(receipt.paystack_reference, started.reference);
    assert.equal(receipt.member_name, "Ada Member");
    assert.equal(receipt.member_email, w.member.email);
    assert.equal(receipt.group_name, "Rice Group");
    assert.equal(receipt.product_name, "Rice 50kg");

    // The owner and admins may read it; nobody else.
    await paymentService.getReceipt(started.contribution.id, w.admin);
    await assert.rejects(
      paymentService.getReceipt(started.contribution.id, w.stranger),
      /Payment not found/
    );
  });

  test("a receipt that failed to generate is rebuilt without touching the confirmed payment", async () => {
    const w = await makeWorld();
    const started = await start(w);

    mock.pay(started.reference);
    await paymentService.processPaystackReference(started.reference);

    const original = (await reload(started.contribution.id)).receipt_number;

    await models.Contribution.update(
      { receipt_number: null, receipt_generated_at: null, receipt_error: "boom" },
      { where: { id: started.contribution.id } }
    );

    const receipt = await paymentService.getReceipt(started.contribution.id, w.member);
    const row = await reload(started.contribution.id);

    assert.equal(row.status, "confirmed");
    assert.equal(receipt.receipt_number, original);
    assert.equal(row.receipt_error, null);
  });

  /* --------------------- refunds and existing behaviour --------------------- */

  test("a pending payment triggers no refund; the verified one syncs the refund once", async () => {
    const w = await makeWorld();
    const started = await start(w, "1500.00");

    await w.membership.update({ status: "withdrawing" });
    const withdrawal = await models.WithdrawalRequest.create({
      group_member_id: w.membership.id,
      status: "awaiting_replacement",
    });

    const refunds = () =>
      models.Contribution.findAll({
        where: { group_member_id: w.membership.id, type: "refund" },
      });

    // Still pending: nothing is refunded.
    assert.equal((await refunds()).length, 0);

    mock.pay(started.reference);
    await paymentService.processPaystackReference(started.reference);
    await paymentService.processPaystackReference(started.reference); // duplicate

    const created = await refunds();

    assert.equal(created.length, 1);
    assert.equal(created[0].status, "pending");
    assert.equal(created[0].amount, "1500.00");
    assert.equal(Number(created[0].withdrawal_request_id), Number(withdrawal.id));
    assert.equal(Number(created[0].submitted_by), Number(w.admin.id));

    await withdrawal.reload();
    assert.equal(withdrawal.refund_amount, "1500.00");
  });

  test("manual contribution submissions are rejected", async () => {
    const w = await makeWorld();

    const error = await new Promise((resolve) => {
      const returned = controller.submitContribution(
        {
          params: { membershipId: String(w.membership.id) },
          body: { amount: "1000", method: "cash", payment_date: "2026-12-20" },
          user: w.member,
        },
        fakeRes(),
        resolve
      );
      Promise.resolve(returned).catch(resolve);
    });

    assert.match(error.message, /no longer accepted/);
    assert.equal(error.statusCode ?? error.status, 400);
    assert.equal(await models.Contribution.count(), 0);
    assert.equal(contributionService.submitContribution, undefined);
  });

  test("an admin cannot confirm or reject an unverified Paystack payment", async () => {
    const w = await makeWorld();
    const started = await start(w);

    await assert.rejects(
      contributionService.verifyContribution(started.contribution.id, w.admin),
      /cannot be verified manually/
    );
    await assert.rejects(
      contributionService.rejectContribution(started.contribution.id, "no", w.admin),
      /cannot be rejected manually/
    );

    assert.equal((await reload(started.contribution.id)).status, "pending");

    const pending = await contributionService.listPendingContributions({ page: 1, limit: 20 });
    const row = pending.contributions.find((c) => c.id === started.contribution.id);

    assert.ok(row);
    assert.equal(row.paystack_reference, started.reference);
    assert.equal((await confirmedList()).length, 0);
  });

  /* ---------------------------- historical records ---------------------------- */

  test("historical manual payments stay intact and still count toward the balance", async () => {
    const w = await makeWorld({ amountDue: "5000.00" });

    const base = {
      group_member_id: w.membership.id,
      type: "payment",
      payment_date: "2026-11-01",
      submitted_by: w.member.id,
    };

    const confirmedOld = await models.Contribution.create({
      ...base,
      amount: "1000.00",
      method: "bank_transfer",
      reference: "TRF-001",
      reference_key: "bank_transfer:trf-001",
      status: "confirmed",
      verified_by: w.admin.id,
      verified_at: new Date("2026-11-02T10:00:00Z"),
    });
    const pendingOld = await models.Contribution.create({
      ...base,
      amount: "500.00",
      method: "cash",
      reference: "CASH-1",
      reference_key: "cash:cash-1",
      status: "pending",
    });
    const rejectedOld = await models.Contribution.create({
      ...base,
      amount: "300.00",
      method: "pos",
      reference: "POS-9",
      reference_key: "pos:pos-9",
      status: "rejected",
      rejection_reason: "Receipt unreadable",
    });

    // A Paystack payment runs through the whole flow.
    const started = await start(w, "1500.00");
    mock.pay(started.reference);
    await paymentService.processPaystackReference(started.reference);

    // The old confirmed and rejected rows are untouched.
    const keptConfirmed = await reload(confirmedOld.id);
    assert.equal(keptConfirmed.method, "bank_transfer");
    assert.equal(keptConfirmed.status, "confirmed");
    assert.equal(keptConfirmed.reference, "TRF-001");
    assert.equal(keptConfirmed.amount, "1000.00");
    assert.equal(Number(keptConfirmed.verified_by), Number(w.admin.id));

    const keptRejected = await reload(rejectedOld.id);
    assert.equal(keptRejected.status, "rejected");
    assert.equal(keptRejected.rejection_reason, "Receipt unreadable");

    // An old pending manual payment can still be verified by an admin.
    const verified = await contributionService.verifyContribution(pendingOld.id, w.admin);
    assert.equal(verified.status, "confirmed");
    assert.equal(Number(verified.verified_by), Number(w.admin.id));

    // 5000 due - 1000 - 500 - 1500 = 2000 left.
    await assert.rejects(start(w, "2000.01"), /outstanding amount/);
    await start(w, "2000.00");
  });

  test("an admin can still reject a historical manual payment", async () => {
    const w = await makeWorld();

    const old = await models.Contribution.create({
      group_member_id: w.membership.id,
      type: "payment",
      amount: "700.00",
      method: "other",
      reference: "OLD-1",
      reference_key: "other:old-1",
      payment_date: "2026-11-01",
      status: "pending",
      submitted_by: w.member.id,
    });

    const rejected = await contributionService.rejectContribution(
      old.id,
      "Could not match this payment",
      w.admin
    );

    assert.equal(rejected.status, "rejected");
  });
});