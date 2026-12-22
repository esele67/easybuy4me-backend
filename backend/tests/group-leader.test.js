import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_RULES,
  buildTermsSnapshot,
  checkRules,
  hashTerms,
  summarizeMoney,
} from "../src/modules/group-leader/services/calculations.js";

test("only confirmed money counts as received or refunded", () => {
  const members = [{ id: 1, status: "active", amount_due: "100.00" }];
  const row = (type, status, amount) => ({ group_member_id: 1, type, status, amount });
  const money = summarizeMoney(members, [
    row("payment", "confirmed", "60.00"),
    row("payment", "pending", "40.00"),
    row("payment", "abandoned", "10.00"),
    row("refund", "pending", "5.00"),
    row("refund", "confirmed", "20.00"),
  ]);
  assert.equal(money.confirmed_payments, "60.00");
  assert.equal(money.pending_payments, "40.00");
  assert.equal(money.rejected_payments, "10.00");
  assert.equal(money.refunds_pending, "5.00");
  assert.equal(money.net_confirmed, "40.00");
  assert.equal(money.outstanding, "60.00");
});

test("platform rules limit what a leader can choose", () => {
  const data = { target_quantity: 5, max_units_per_member: 1, replacement_period_days: 7, contribution_mode: "flexible", penalty_amount: 500 };
  assert.match(checkRules(data, DEFAULT_RULES), /penalty/);
  assert.equal(checkRules(data, { ...DEFAULT_RULES, penalty_options: [500] }), null);
  assert.match(checkRules({ ...data, penalty_amount: 0 }, { ...DEFAULT_RULES, max_target_quantity: 4 }), /Group size/);
});

test("the same terms always give the same version hash", () => {
  const a = buildTermsSnapshot({ bulk_price: "80", penalty_amount: 0, withdrawals_allowed: 1 });
  const b = buildTermsSnapshot({ bulk_price: "80.00", penalty_amount: "0.00", withdrawals_allowed: true });
  assert.equal(hashTerms(a), hashTerms(b));
  assert.notEqual(hashTerms(a), hashTerms({ ...a, payment_deadline: "2027-01-01" }));
});
