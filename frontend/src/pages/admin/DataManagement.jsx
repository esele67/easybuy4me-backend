import { useCallback, useEffect, useRef, useState } from "react";
import { Archive, ChevronLeft, ChevronRight, Eye, Loader2, Search, Trash2, X } from "lucide-react";
import service from "../../services/dataManagementService";
import { useToast } from "../../context/ToastContext";
import Table from "../../components/ui/Table";
import Dropdown from "../../components/ui/Dropdown";

// key, label, status filter options
const TABS = [
  ["users", "Users", ["active", "suspended"]],
  ["products", "Products", ["active", "inactive"]],
  ["purchasing-groups", "Purchasing Groups", ["open", "ordered", "completed", "cancelled"]],
  ["group-members", "Group Members", ["active", "withdrawing", "withdrawn", "removed"]],
  ["orders", "Orders", ["placed", "processing", "shipped", "received", "completed", "cancelled"]],
  ["deliveries", "Deliveries", ["pending", "ready", "out_for_delivery", "completed", "cancelled"]],
  ["withdrawals", "Withdrawals", ["requested", "awaiting_replacement", "completed", "rejected", "cancelled"]],
  ["contributions", "Contributions / Payments", ["pending", "confirmed", "rejected", "failed", "abandoned"]],
  ["reconciliations", "Reconciliation", []],
];
const ARCHIVABLE = ["users", "products", "purchasing-groups"];

const input = "rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary";
const secondary = "inline-flex items-center justify-center gap-2 rounded-xl border border-line px-5 py-3 text-sm font-semibold text-text hover:bg-white disabled:opacity-50";
const primary = "inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";

const readable = (value) => String(value ?? "").replaceAll("_", " ");
const errorText = (error) => error?.response?.data?.message || error?.message || "Something went wrong.";
const titleOf = (row) =>
  row.full_name || row.name || row.reference || row.receipt_number || row.member_name ||
  (row.order_id ? `Order #${row.order_id}` : row.group_id ? `Group #${row.group_id}` : `Record #${row.id}`);
const infoOf = (row) =>
  [row.email, row.sku, row.amount && `₦${Number(row.amount).toLocaleString("en-NG")}`, row.type, row.method,
    row.revision && `Revision ${row.revision}`].filter(Boolean).join(" · ");

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-3"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-3xl border border-line bg-cream shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="font-extrabold text-text">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-text-muted hover:bg-blush"><X size={20} /></button>
        </div>
        <div className="space-y-4 overflow-y-auto p-5 text-sm text-text">{children}</div>
      </div>
    </div>
  );
}

export default function DataManagement() {
  const { showToast } = useToast();
  const [mode, setMode] = useState(null);
  const [category, setCategory] = useState("users");
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ records: [], pagination: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState([]);
  const [details, setDetails] = useState(null);
  const [plan, setPlan] = useState(null);
  const [confirmText, setConfirmText] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);

  useEffect(() => {
    service.config().then((c) => setMode(c.mode)).catch((e) => showToast(errorText(e), "error"));
  }, [showToast]);

  useEffect(() => {
    const timer = setTimeout(() => { setTerm(search.trim()); setPage(1); }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => setSelected([]), [category, term, status]);

  const load = useCallback(async () => {
    const request = ++latest.current;
    setLoading(true);
    setError("");
    try {
      const data = await service.list(category, { page, limit: 20, search: term, status });
      if (request !== latest.current) return;
      if (!data.records.length && page > 1) return setPage(page - 1);
      setResult(data);
    } catch (e) {
      if (request === latest.current) { setError(errorText(e)); setResult({ records: [], pagination: {} }); }
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [category, page, term, status]);

  useEffect(() => { load(); }, [load]);

  const changeCategory = (next) => {
    setCategory(next); setStatus(""); setSearch(""); setTerm(""); setPage(1);
    setResult({ records: [], pagination: {} });
  };

  const toggle = (id) =>
    setSelected((current) => current.includes(id) ? current.filter((x) => x !== id) : [...current, id]);
  const pageIds = result.records.map((r) => r.id);

  const openDetails = async (row) => {
    try { setDetails(await service.detail(category, row.id)); }
    catch (e) { showToast(errorText(e), "error"); }
  };

  const openPreview = async (ids) => {
    if (ids.length > 50) return showToast("Select 50 records or fewer.", "error");
    setBusy(true);
    try {
      const data = await service.preview(category, ids);
      setConfirmText(""); setReason("");
      setPlan({ ...data, ids, category });
    } catch (e) { showToast(errorText(e), "error"); }
    finally { setBusy(false); }
  };

  const confirmDelete = async () => {
    setBusy(true);
    try {
      const done = await service.remove({ category: plan.category, ids: plan.ids, token: plan.token, confirm: true, confirmText, reason: reason.trim() || undefined });
      showToast(`Deleted ${done.total} record(s).`, "success");
      setPlan(null); setSelected([]);
      await load();
    } catch (e) { showToast(errorText(e), "error"); }
    finally { setBusy(false); }
  };

  const archive = async (id) => {
    const verb = category === "users" ? "Suspend this user" : category === "products" ? "Deactivate this product" : "Archive this group";
    if (!window.confirm(`${verb}?`)) return;
    setBusy(true);
    try {
      await service.archive(category, id, reason.trim());
      showToast("Done. The record was kept.", "success");
      setPlan(null);
      await load();
    } catch (e) { showToast(errorText(e), "error"); }
    finally { setBusy(false); }
  };

  const columns = [
    { key: "select", label: "Select", render: (row) => (
      <input type="checkbox" className="h-4 w-4 accent-primary-dark" aria-label={`Select record ${row.id}`}
        checked={selected.includes(row.id)} onClick={(e) => e.stopPropagation()} onChange={() => toggle(row.id)} />
    ) },
    { key: "record", label: "Record", render: (row) => (
      <div><p className="font-bold">{titleOf(row)}</p><p className="text-xs opacity-70">#{row.id} {infoOf(row)}</p></div>
    ) },
    { key: "status", label: "Status", render: (row) => (
      <span className="capitalize">{row.archived_at ? "archived" : readable(row.status) || "—"}</span>
    ) },
    { key: "created", label: "Created", render: (row) => row.created_at ? new Date(row.created_at).toLocaleDateString("en-NG", { dateStyle: "medium" }) : "—" },
    { key: "eligibility", label: "Deletion", render: (row) => (
      <span title={row.blocked_reason || "Related records are checked before deleting."}
        className={`rounded-full px-3 py-1 text-xs font-bold ${row.blocked_reason ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>
        {row.blocked_reason ? "Protected" : "Check on delete"}
      </span>
    ) },
    { key: "actions", label: "Action", headerClassName: "text-right", cellClassName: "text-right", render: (row) => (
      <Dropdown items={[
        { label: "View details", icon: <Eye size={16} />, onClick: () => openDetails(row) },
        ...(ARCHIVABLE.includes(category) ? [{ label: category === "users" ? "Suspend" : category === "products" ? "Deactivate" : "Archive", icon: <Archive size={16} />, disabled: busy, onClick: () => archive(row.id) }] : []),
        { label: "Delete", icon: <Trash2 size={16} />, danger: true, disabled: busy, onClick: () => openPreview([row.id]) },
      ]} />
    ) },
  ];

  const reconciliation = category.endsWith("reconciliations");
  const statuses = TABS.find((t) => t[0] === category)?.[2] || [];
  const totalPages = Math.max(result.pagination.totalPages || 1, 1);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-text sm:text-3xl">Data Management</h1>
          <p className="mt-1 text-sm text-text-muted">Review, archive and delete records.</p>
        </div>
        {mode && (
          <span className={`w-fit rounded-full px-4 py-2 text-sm font-bold ${mode === "testing" ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800"}`}>
            {mode === "testing" ? "Testing Mode: test data can be permanently deleted" : "Production Mode: business history is protected"}
          </span>
        )}
      </div>

      <section className="space-y-5 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6">
        <div className="flex gap-6 overflow-x-auto border-b border-line">
          {TABS.map(([key, label]) => {
            const active = key === category || (key === "reconciliations" && reconciliation);
            return (
              <button key={key} type="button" onClick={() => changeCategory(key)}
                className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-semibold ${active ? "border-primary-dark text-primary-dark" : "border-transparent text-text-muted hover:text-primary"}`}>
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search or enter a record ID..." className={`${input} w-full pl-10`} />
          </div>
          {statuses.length > 0 && (
            <select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className={`${input} capitalize`}>
              <option value="">All statuses</option>
              {statuses.map((s) => <option key={s} value={s}>{readable(s)}</option>)}
            </select>
          )}
          {reconciliation && (
            <select aria-label="Reconciliation type" value={category} onChange={(e) => changeCategory(e.target.value)} className={input}>
              <option value="reconciliations">Group reports</option>
              <option value="order-reconciliations">Old order reports</option>
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={secondary} disabled={!pageIds.length}
            onClick={() => setSelected((c) => pageIds.every((id) => c.includes(id)) ? c.filter((id) => !pageIds.includes(id)) : [...new Set([...c, ...pageIds])])}>
            Select / clear page
          </button>
          <button type="button" className={primary} disabled={!selected.length || busy} onClick={() => openPreview(selected)}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} Delete selected ({selected.length})
          </button>
        </div>

        {error ? (
          <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error} <button type="button" onClick={load} className="font-bold underline">Try again</button></p>
        ) : (
          <Table columns={columns} data={result.records} loading={loading} onRowClick={openDetails} emptyMessage="No records found." />
        )}

        <div className="flex items-center justify-end gap-2 text-sm text-text-muted">
          <span>{result.pagination.total || 0} records · Page {page} of {totalPages}</span>
          <button type="button" aria-label="Previous page" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)} className="rounded-lg p-2 hover:bg-blush disabled:opacity-40"><ChevronLeft size={18} /></button>
          <button type="button" aria-label="Next page" disabled={page >= totalPages || loading} onClick={() => setPage(page + 1)} className="rounded-lg p-2 hover:bg-blush disabled:opacity-40"><ChevronRight size={18} /></button>
        </div>
      </section>

      {details && (
        <Modal title={titleOf(details)} onClose={() => setDetails(null)}>
          {details.blocked_reason && <p className="rounded-xl bg-red-50 p-3 text-red-700">{details.blocked_reason}</p>}
          <dl className="grid gap-3 sm:grid-cols-2">
            {Object.entries(details).filter(([k]) => k !== "blocked_reason").map(([key, value]) => (
              <div key={key} className="min-w-0">
                <dt className="text-xs font-semibold uppercase text-text-muted">{readable(key)}</dt>
                <dd className="break-words font-medium">{value === null || value === "" ? "—" : typeof value === "object" ? JSON.stringify(value) : String(value)}</dd>
              </div>
            ))}
          </dl>
        </Modal>
      )}

      {plan && (
        <Modal title={`Delete ${plan.ids.length} selected record(s)?`} onClose={() => !busy && setPlan(null)}>
          <ul className="space-y-1">
            {plan.selected.map((row) => <li key={row.id} className="font-bold">#{row.id} {titleOf(row)} <span className="font-normal text-text-muted">{infoOf(row)}</span></li>)}
          </ul>
          <div className="rounded-2xl border border-line bg-white p-4">
            <p className="mb-2 font-extrabold">{plan.total} record(s) affected, including related records</p>
            {Object.entries(plan.counts).map(([name, count]) => (
              <div key={name} className="flex justify-between capitalize"><span>{readable(name)}</span><strong>{count}</strong></div>
            ))}
          </div>
          <ul className="list-disc space-y-1 rounded-xl bg-amber-50 py-3 pl-8 pr-3 text-amber-800">
            {plan.warnings.map((w) => <li key={w}>{w}</li>)}
          </ul>
          {plan.allowed ? (
            <>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={2} placeholder="Reason (optional)" className={`${input} w-full`} />
              {plan.highImpact && (
                <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="Type DELETE to confirm" className={`${input} w-full`} />
              )}
            </>
          ) : (
            <div className="rounded-xl bg-red-50 p-3 text-red-700">
              <p className="font-bold">{plan.mode === "production" ? "Production mode" : "Testing mode"} does not allow this deletion. Nothing will be deleted.</p>
              {plan.blockers.slice(0, 10).map((b, i) => <p key={i} className="mt-1 capitalize">{readable(b.table)} #{b.id}: {b.reason}</p>)}
              {plan.blockers.length > 10 && <p>And {plan.blockers.length - 10} more.</p>}
            </div>
          )}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button type="button" className={secondary} disabled={busy} onClick={() => setPlan(null)}>Cancel</button>
            {plan.canArchive && plan.ids.length === 1 && (
              <button type="button" className={secondary} disabled={busy} onClick={() => archive(plan.ids[0])}><Archive size={16} /> Archive instead</button>
            )}
            {plan.allowed && (
              <button type="button" className={primary} disabled={busy || (plan.highImpact && confirmText !== "DELETE")} onClick={confirmDelete}>
                {busy && <Loader2 size={16} className="animate-spin" />} Permanently delete
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}