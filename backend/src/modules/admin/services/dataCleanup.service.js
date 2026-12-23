import crypto from "node:crypto";
import { sequelize } from "../../../models/index.js";
import ApiError from "../../../utils/ApiError.js";
import { MODE, ARCHIVE, blockReason } from "./cleanupPolicy.js";

export const CATEGORIES = {
  users: ["users", ["full_name", "email", "phone"]],
  products: ["products", ["name", "sku", "category"]],
  "purchasing-groups": ["purchasing_groups", ["name"]],
  "group-members": ["group_members", ["full_name", "phone"]],
  orders: ["orders", ["reference", "supplier_name"]],
  deliveries: ["deliveries", ["recipient_phone", "delivery_address"]],
  withdrawals: ["withdrawal_requests", ["reason"]],
  contributions: ["contributions", ["reference", "paystack_reference", "receipt_number"]],
  reconciliations: ["group_reconciliations", ["notes"], false],
  "order-reconciliations": ["order_reconciliations", ["notes"]],
};

// parent: [child table, column]. Children are deleted with the parent.
const byGroup = ["group_members", "orders", "group_reconciliations", "group_reviews", "group_terms",
  "group_terms_acceptances", "extension_requests", "notifications", "withdrawal_resolutions"];
const OWNS = {
  products: [["purchasing_groups", "product_id"], ["orders", "product_id"], ["product_group_prices", "product_id"]],
  users: [["group_members", "user_id"], ["cooperative_members", "user_id"], ["notifications", "user_id"], ["group_terms_acceptances", "user_id"]],
  purchasing_groups: byGroup.map((t) => [t, "group_id"]),
  group_terms: [["group_terms_acceptances", "terms_id"]],
  group_members: [["contributions", "group_member_id"], ["withdrawal_requests", "group_member_id"], ["withdrawal_resolutions", "group_member_id"],
    ["orders", "group_member_id"], ["orders", "active_membership_id"], ["deliveries", "group_member_id"]],
  orders: [["deliveries", "order_id"], ["order_reconciliations", "order_id"]],
  deliveries: [["delivery_adjustments", "delivery_id"]],
  delivery_adjustments: [["contributions", "delivery_adjustment_id"]],
  withdrawal_requests: [["contributions", "withdrawal_request_id"], ["withdrawal_resolutions", "withdrawal_request_id"]],
};

// A surviving record pointing at a deleted one blocks the deletion.
const REFS = {
  users: ["purchasing_groups.leader_id", "purchasing_groups.cancelled_by", "cooperatives.manager_id", "group_members.added_by",
    "contributions.submitted_by", "contributions.verified_by", "orders.placed_by", "deliveries.agent_id",
    "delivery_adjustments.recorded_by", "withdrawal_requests.decided_by", "withdrawal_resolutions.submitted_by",
    "withdrawal_resolutions.reviewed_by", "order_reconciliations.finalized_by", "group_reconciliations.finalized_by",
    "extension_requests.requested_by", "extension_requests.decided_by", "group_reviews.reviewed_by", "product_group_prices.set_by"],
  group_members: ["withdrawal_requests.replacement_member_id"],
  contributions: ["withdrawal_resolutions.refund_contribution_id"],
};

const ORDER = ["notifications", "group_terms_acceptances", "group_terms", "group_reviews", "extension_requests",
  "group_reconciliations", "order_reconciliations", "withdrawal_resolutions", "contributions", "delivery_adjustments",
  "deliveries", "orders", "withdrawal_requests", "group_members", "cooperative_members", "product_group_prices",
  "purchasing_groups", "products", "users"];

const HIDDEN = ["password_hash", "google_id", "password_reset_token_hash", "password_reset_expires_at", "paystack_authorization_url", "profile_picture_public_id"];
const clean = (row) => Object.fromEntries(Object.entries(row).filter(([k]) => !HIDDEN.includes(k)));

const select = (sql, replacements, t) =>
  sequelize.query(sql, { replacements, type: "SELECT", transaction: t });
const find = (table, col, ids, t) =>
  select(`SELECT * FROM ${table} WHERE ${col} IN (:ids)${t ? " FOR UPDATE" : ""}`, { ids }, t);

function category(name) {
  if (!Object.hasOwn(CATEGORIES, name)) throw new ApiError(400, "Unknown category.");
  return CATEGORIES[name];
}

async function buildPlan(name, ids, t) {
  const [root] = category(name);
  const selected = await find(root, "id", ids, t);
  if (selected.length !== new Set(ids).size) throw new ApiError(404, "Some selected records no longer exist.");

  const plan = { [root]: new Map(selected.map((r) => [Number(r.id), r])) };
  const queue = [[root, selected]];
  while (queue.length) {
    const [parent, rows] = queue.shift();
    for (const [child, col] of OWNS[parent] || []) {
      const found = await find(child, col, rows.map((r) => r.id), t);
      plan[child] ||= new Map();
      const fresh = found.filter((r) => !plan[child].has(Number(r.id)));
      fresh.forEach((r) => plan[child].set(Number(r.id), r));
      if (fresh.length) queue.push([child, fresh]);
    }
  }

  const blockers = [];
  for (const [table, rows] of Object.entries(plan)) {
    for (const [id, row] of rows) {
      const reason = blockReason(table, row);
      if (reason) blockers.push({ table, id, reason });
    }
    for (const ref of rows.size ? REFS[table] || [] : []) {
      const [other, col] = ref.split(".");
      for (const r of await find(other, col, [...rows.keys()], t)) {
        if (!plan[other]?.has(Number(r.id))) blockers.push({ table: other, id: Number(r.id), reason: `Still refers to this record through ${col}. Delete it first.` });
      }
    }
  }

  const counts = Object.fromEntries(Object.entries(plan).filter(([, m]) => m.size).map(([k, m]) => [k, m.size]));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const keys = Object.entries(plan).flatMap(([k, m]) => [...m.keys()].map((id) => `${k}:${id}`)).sort();
  const highImpact = total > 1 || ["contributions", "orders", "withdrawals", "reconciliations", "order-reconciliations", "users"].includes(name);

  return { plan, selected, counts, total, blockers, highImpact, token: crypto.createHash("sha256").update(keys.join()).digest("hex") };
}

export async function preview(name, ids) {
  const p = await buildPlan(name, ids);
  const warnings = ["Deletion is permanent. No Paystack refund or reversal is made."];
  if (p.counts.contributions) warnings.push("Balances change. A deleted refund may be recreated if the member is still owed money.");
  if (p.counts.orders && !p.counts.purchasing_groups) warnings.push("The purchasing group keeps its current status.");
  if (p.counts.withdrawal_requests) warnings.push("Members awaiting replacement return to active.");
  const root = CATEGORIES[name][0];
  return {
    mode: MODE, allowed: !p.blockers.length, permanent: true, highImpact: p.highImpact, token: p.token,
    selected: p.selected.map(clean), counts: p.counts, total: p.total, blockers: p.blockers, warnings,
    directlyRelated: (OWNS[root] || []).map(([t]) => t).filter((t) => p.counts[t]),
    affected: Object.fromEntries(Object.entries(p.plan).map(([k, m]) => [k, [...m.keys()]])),
    canArchive: Boolean(ARCHIVE[root]),
  };
}

const audit = (t, admin, action, name, ids, reason, counts, records) =>
  sequelize.query(
    "INSERT INTO deletion_audits (admin_id, admin_email, action, category, record_ids, mode, reason, counts, records) VALUES (:admin, :email, :action, :name, :ids, :mode, :reason, :counts, :records)",
    { transaction: t, replacements: { admin: admin.id, email: admin.email, action, name, ids: JSON.stringify(ids), mode: MODE,
      reason: reason || null, counts: JSON.stringify(counts), records: JSON.stringify(records) } }
  );

export async function remove(name, { ids, token, confirm, confirmText, reason }, admin) {
  return sequelize.transaction(async (t) => {
    const p = await buildPlan(name, ids, t);
    if (p.blockers.length) throw new ApiError(409, `Deletion blocked. ${p.blockers[0].table} #${p.blockers[0].id}: ${p.blockers[0].reason}`);
    if (p.token !== token) throw new ApiError(409, "Records changed since the preview. Preview again.");
    if (confirm !== true || (p.highImpact && confirmText !== "DELETE")) throw new ApiError(400, "Confirmation required. Type DELETE.");

    for (const w of p.plan.withdrawal_requests?.values() || []) {
      await sequelize.query("UPDATE group_members SET status = 'active' WHERE id = :id AND status = 'withdrawing'",
        { transaction: t, replacements: { id: w.group_member_id } });
    }
    for (const table of ORDER) {
      const keys = [...(p.plan[table]?.keys() || [])];
      if (keys.length) await sequelize.query(`DELETE FROM ${table} WHERE id IN (:ids)`, { transaction: t, replacements: { ids: keys } });
    }
    await audit(t, admin, "delete", name, ids, reason, p.counts, p.selected.map(clean));
    return { counts: p.counts, total: p.total };
  });
}

export async function archive(name, id, admin, reason) {
  const [table] = category(name);
  if (!ARCHIVE[table]) throw new ApiError(400, "Archiving is not supported for this category.");
  await sequelize.transaction(async (t) => {
    const [row] = await find(table, "id", [id], t);
    if (!row) throw new ApiError(404, "Record not found.");
    if (table === "users" && ["admin", "super_admin"].includes(row.role)) throw new ApiError(403, "Administrator accounts are protected.");
    if (table === "purchasing_groups") {
      // Only finished groups can be hidden, so nobody loses one that is still running.
      const orders = await find("orders", "group_id", [id], t);
      const finished = row.status === "cancelled" ||
        (orders.length > 0 && orders.every((o) => ["completed", "cancelled"].includes(o.status)));
      if (!finished) throw new ApiError(409, "Only cancelled groups, or groups whose orders are all finished, can be archived.");
      await sequelize.query("UPDATE purchasing_groups SET archived_at = NOW() WHERE id = :id", { transaction: t, replacements: { id } });
    } else {
      await sequelize.query(`UPDATE ${table} SET status = :status WHERE id = :id`, { transaction: t, replacements: { status: ARCHIVE[table], id } });
    }
    await audit(t, admin, "archive", name, [id], reason, {}, [clean(row)]);
  });
}

export async function list(name, { page = 1, limit = 20, search = "", status = "" }) {
  const [table, cols, hasStatus = true] = category(name);
  page = Math.max(Number.parseInt(page, 10) || 1, 1);
  limit = Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), 100);
  const where = [];
  const values = { limit, offset: (page - 1) * limit };
  if (search) {
    where.push(`(${[...cols.map((c) => `t.${c} LIKE :like`), "t.id = :exact"].join(" OR ")})`);
    Object.assign(values, { like: `%${search}%`, exact: Number(search) || 0 });
  }
  if (status && hasStatus) { where.push("t.status = :status"); values.status = String(status); }
  const sql = where.length ? ` WHERE ${where.join(" AND ")}` : "";
  const member = ["orders", "deliveries", "withdrawal_requests", "contributions"].includes(table)
    ? ", (SELECT m.full_name FROM group_members m WHERE m.id = t.group_member_id) AS member_name" : "";
  const rows = await select(`SELECT t.*${member} FROM ${table} t${sql} ORDER BY t.id DESC LIMIT :limit OFFSET :offset`, values);
  const [{ total }] = await select(`SELECT COUNT(*) AS total FROM ${table} t${sql}`, values);
  return {
    records: rows.map((r) => ({ ...clean(r), blocked_reason: blockReason(table, r) })),
    pagination: { page, limit, total: Number(total), totalPages: Math.ceil(total / limit) },
  };
}

export async function detail(name, id) {
  const [table] = category(name);
  const [row] = await find(table, "id", [id]);
  if (!row) throw new ApiError(404, "Record not found.");
  return { ...clean(row), blocked_reason: blockReason(table, row) };
}