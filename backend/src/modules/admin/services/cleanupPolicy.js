// All deletion policy lives here.
export const MODE = process.env.DATA_CLEANUP_MODE === "testing" ? "testing" : "production";

// A live deployment must not start in testing mode. APP_ENV=staging marks a hosted test site.
if (MODE === "testing" && process.env.NODE_ENV === "production" && process.env.APP_ENV !== "staging") {
  throw new Error("DATA_CLEANUP_MODE=testing is not allowed in production (set APP_ENV=staging only on a test server).");
}

// Real money: blocked in BOTH modes. Pending counts, because money can still arrive.
function realMoney(r) {
  if (r.method !== "paystack") return false;
  const since = process.env.PAYSTACK_LIVE_SINCE; // YYYY-MM-DD
  const live = !process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_test_") ||
    (since && new Date(r.created_at) >= new Date(since));
  return Boolean(live && (["confirmed", "pending"].includes(r.status) || r.paid_at || r.paystack_transaction_id));
}

const PRODUCTION = {
  contributions: (r) => r.status === "confirmed" || (r.method === "paystack" && r.status === "pending"),
  orders: (r) => ["shipped", "received", "completed"].includes(r.status) || r.reconciled_at,
  deliveries: (r) => r.status === "completed" || r.fee_status === "paid",
  delivery_adjustments: () => true,
  withdrawal_requests: (r) => ["awaiting_replacement", "completed"].includes(r.status),
  withdrawal_resolutions: (r) => r.status === "completed",
  order_reconciliations: () => true,
  group_reconciliations: () => true,
  purchasing_groups: (r) => ["ordered", "completed"].includes(r.status),
};

export function blockReason(table, row) {
  if (table === "users" && ["admin", "super_admin"].includes(row.role)) return "Administrator accounts are protected.";
  if (table === "contributions" && realMoney(row)) return "Possible real Paystack money. The record must be kept.";
  if (MODE === "production" && PRODUCTION[table]?.(row)) return "Protected business history (production mode).";
  return null;
}

export const ARCHIVE = { users: "suspended", products: "inactive", purchasing_groups: "archived" };