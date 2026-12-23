
// All deletion policy lives here.

// Supports switching between production and testing cleanup modes
// without changing NODE_ENV or APP_ENV on the live Render service.
export const MODE =
  process.env.DATA_CLEANUP_MODE === "testing" ? "testing" : "production";

// Real Paystack money is protected in BOTH modes.
// Pending transactions are protected because money may still arrive.
function realMoney(r) {
  if (r.method !== "paystack") return false;

  const since = process.env.PAYSTACK_LIVE_SINCE; // YYYY-MM-DD

  const live =
    !process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_test_") ||
    (since && new Date(r.created_at) >= new Date(since));

  return Boolean(
    live &&
      (["confirmed", "pending"].includes(r.status) ||
        r.paid_at ||
        r.paystack_transaction_id)
  );
}

// Additional protections that apply in production cleanup mode.
const PRODUCTION = {
  contributions: (r) =>
    r.status === "confirmed" ||
    (r.method === "paystack" && r.status === "pending"),

  orders: (r) =>
    ["shipped", "received", "completed"].includes(r.status) ||
    r.reconciled_at,

  deliveries: (r) =>
    r.status === "completed" || r.fee_status === "paid",

  delivery_adjustments: () => true,

  withdrawal_requests: (r) =>
    ["awaiting_replacement", "completed"].includes(r.status),

  withdrawal_resolutions: (r) => r.status === "completed",

  order_reconciliations: () => true,

  group_reconciliations: () => true,

  purchasing_groups: (r) =>
    ["ordered", "completed"].includes(r.status),
};

export function blockReason(table, row) {
  // Never allow administrator accounts to be deleted.
  if (
    table === "users" &&
    ["admin", "super_admin"].includes(row.role)
  ) {
    return "Administrator accounts are protected.";
  }

  // Never allow real Paystack transactions to be deleted,
  // even when DATA_CLEANUP_MODE=testing.
  if (table === "contributions" && realMoney(row)) {
    return "Possible real Paystack money. The record must be kept.";
  }

  // Production mode protects completed business history.
  // Testing mode relaxes these additional protections.
  if (MODE === "production" && PRODUCTION[table]?.(row)) {
    return "Protected business history (production mode).";
  }

  return null;
}

export const ARCHIVE = {
  users: "suspended",
  products: "inactive",
  purchasing_groups: "archived",
};
