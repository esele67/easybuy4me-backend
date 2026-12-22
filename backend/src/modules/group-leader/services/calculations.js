// Pure helpers: no database access, so they can be tested on their own.
import crypto from "node:crypto";
import Decimal from "decimal.js";

export const DEFAULT_RULES = Object.freeze({
  min_target_quantity: null,
  max_target_quantity: null,
  max_units_per_member: null,
  min_replacement_days: null,
  max_replacement_days: null,
  contribution_modes: ["flexible", "scheduled", "suggested"],
  penalty_options: [0],
  require_group_price: false,
  leader_can_approve_group: true,
});

// Returns why the settings break a platform rule, or null. A null limit means no limit.
export function checkRules(data, rules) {
  const outside = (value, min, max) =>
    (min !== null && value < min) || (max !== null && value > max);
  const range = (min, max) =>
    min !== null && max !== null ? `between ${min} and ${max}` : min !== null ? `at least ${min}` : `at most ${max}`;

  if (outside(data.target_quantity, rules.min_target_quantity, rules.max_target_quantity)) {
    return `Group size must be ${range(rules.min_target_quantity, rules.max_target_quantity)}.`;
  }
  if (outside(data.max_units_per_member, null, rules.max_units_per_member)) {
    return `Units per member must be ${range(null, rules.max_units_per_member)}.`;
  }
  // Leaders no longer set this: Admin does when approving the group.
  if (
    data.replacement_period_days != null &&
    outside(data.replacement_period_days, rules.min_replacement_days, rules.max_replacement_days)
  ) {
    return `The replacement period (days) must be ${range(rules.min_replacement_days, rules.max_replacement_days)}.`;
  }
  if (!rules.contribution_modes.includes(data.contribution_mode)) {
    return "That contribution arrangement is not permitted.";
  }
  const penalty = new Decimal(data.penalty_amount || 0);
  if (!penalty.isZero() && !rules.penalty_options.some((option) => penalty.eq(option))) {
    return "Choose one of the permitted penalty amounts.";
  }
  return null;
}

const TERM_FIELDS = [
  "bulk_price",
  "max_units_per_member",
  "contribution_mode",
  "installment_amount",
  "installment_frequency",
  "schedule_start_date",
  "payment_deadline",
  "withdrawals_allowed",
  "withdrawal_cutoff_date",
  "replacement_period_days",
  "penalty_amount",
  "terms_text",
];
const MONEY_FIELDS = new Set(["bulk_price", "installment_amount", "penalty_amount"]);

// Values are normalised so the same terms always produce the same hash.
export function buildTermsSnapshot(group) {
  return Object.fromEntries(
    TERM_FIELDS.map((field) => {
      let value = group[field] ?? null;
      if (value !== null && MONEY_FIELDS.has(field)) value = new Decimal(value).toFixed(2);
      if (field === "withdrawals_allowed") value = Boolean(value);
      return [field, value];
    })
  );
}

// Built from TERM_FIELDS order, because the database may reorder JSON keys.
export const hashTerms = (snapshot) =>
  crypto
    .createHash("sha256")
    .update(JSON.stringify(TERM_FIELDS.map((field) => snapshot[field] ?? null)))
    .digest("hex");

const total = (rows, type, statuses) =>
  rows
    .filter((r) => r.type === type && statuses.includes(r.status))
    .reduce((sum, r) => sum.plus(r.amount), new Decimal(0));

const CURRENT = ["active", "withdrawing"];

// Only confirmed payments are money received; only confirmed refunds are money returned.
export function summarizeMoney(members, records) {
  const ids = new Set(members.map((m) => Number(m.id)));
  const rows = records.filter((r) => ids.has(Number(r.group_member_id)));
  const paid = total(rows, "payment", ["confirmed"]);
  const refunded = total(rows, "refund", ["confirmed"]);

  let due = new Decimal(0);
  let outstanding = new Decimal(0);
  for (const member of members.filter((m) => CURRENT.includes(m.status))) {
    const mine = rows.filter((r) => Number(r.group_member_id) === Number(member.id));
    const net = total(mine, "payment", ["confirmed"]).minus(total(mine, "refund", ["confirmed"]));
    due = due.plus(member.amount_due);
    outstanding = outstanding.plus(Decimal.max(new Decimal(member.amount_due).minus(net), 0));
  }

  return {
    amount_due: due.toFixed(2),
    confirmed_payments: paid.toFixed(2),
    pending_payments: total(rows, "payment", ["pending"]).toFixed(2),
    rejected_payments: total(rows, "payment", ["rejected", "failed", "abandoned"]).toFixed(2),
    outstanding: outstanding.toFixed(2),
    refunds_paid: refunded.toFixed(2),
    refunds_pending: total(rows, "refund", ["pending"]).toFixed(2),
    net_confirmed: paid.minus(refunded).toFixed(2),
  };
}
