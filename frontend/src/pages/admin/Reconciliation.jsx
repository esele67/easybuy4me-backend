import { useCallback, useEffect, useRef, useState } from "react";
import {
  Search, RefreshCw, FileCheck, History, Wallet, TrendingUp, TrendingDown, AlertCircle,
  CheckCircle2, ChevronLeft, ChevronRight, Loader2, X, Eye, ShoppingBag, PackageCheck, Ban, Banknote,
} from "lucide-react";

import adminOpsService from "../../services/adminOpsService";
import { useToast } from "../../context/ToastContext";
import Table from "../../components/ui/Table";
import PersonCell from "../../components/common/PersonCell";
import ProductThumb from "../../components/ui/ProductThumb";
import useProductLookup from "../../hooks/useProductLookup";

const PAGE_SIZE = 10;
const statusTabs = [
  { value: "all", label: "All groups" },
  { value: "open", label: "Open" },
  { value: "completed", label: "Completed" },
  { value: "ordered", label: "Ordered" },
  { value: "cancelled", label: "Cancelled" },
];
const statusStyles = {
  open: "bg-green-100 text-green-700",
  completed: "bg-purple-100 text-purple-700",
  ordered: "bg-blue-100 text-blue-700",
  cancelled: "bg-red-100 text-red-700",
  pending: "bg-amber-100 text-amber-700",
  confirmed: "bg-green-100 text-green-700",
};

const mutedCell = "text-text-muted transition-colors group-hover/row:text-white/80";
const secondaryButton = "inline-flex items-center justify-center gap-2 rounded-xl border border-line px-5 py-3 text-sm font-semibold text-text transition hover:bg-white disabled:opacity-50";
const primaryButton = "inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
const pageButton = "flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-blush hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent";

const formatPrice = (amount) =>
  `₦${Number(amount || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })
    : "—";
};
const getErrorMessage = (error) =>
  error?.response?.data?.message || error?.message || "Something went wrong. Please try again.";
const readable = (value) => String(value || "").replaceAll("_", " ");

function StatusBadge({ status }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold capitalize ${statusStyles[status] || "bg-gray-100 text-gray-600"}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {readable(status) || "Unknown"}
    </span>
  );
}

// Same stat card as the other admin pages.
function StatCard({ label, value, description, icon: Icon }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-primary-dark/15 bg-cream p-5 shadow-md transition duration-200 hover:-translate-y-0.5 hover:border-primary-dark hover:bg-primary-dark hover:shadow-lg hover:shadow-primary-dark/25">
      <Icon aria-hidden="true" strokeWidth={2.2} className="pointer-events-none absolute -bottom-5 -right-3 h-24 w-24 text-primary opacity-[0.07] transition duration-200 group-hover:text-white group-hover:opacity-10" />
      <div className="relative flex items-start justify-between gap-3">
        <h3 className="text-base font-bold text-text transition-colors duration-200 group-hover:text-white">{label}</h3>
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-dark text-white shadow-sm transition-colors duration-200 group-hover:bg-white group-hover:text-primary-dark">
          <Icon size={22} />
        </span>
      </div>
      <div className="relative mt-3">
        <p className="break-words text-2xl font-extrabold leading-tight text-text transition-colors duration-200 group-hover:text-white">{value}</p>
        <p className="mt-2 text-sm text-text-muted transition-colors duration-200 group-hover:text-white/75">{description}</p>
      </div>
    </div>
  );
}

function SummaryCard({ label, value, description, icon: Icon }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-dark text-white"><Icon size={20} /></span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-text-muted">{label}</p>
        <p className="break-words text-lg font-extrabold leading-tight text-text">{value}</p>
        <p className="text-xs text-text-muted">{description}</p>
      </div>
    </div>
  );
}

function AmountSection({ title, icon: Icon, rows }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <h3 className="mb-2 flex items-center gap-2 font-extrabold text-text">
        <Icon size={18} className="text-primary" />
        {title}
      </h3>
      {rows.map(([label, value, negative]) => (
        <div key={label} className="flex items-center justify-between gap-4 border-b border-line py-3 last:border-0">
          <span className="text-sm text-text-muted">{label}</span>
          <span className={`text-right text-sm font-semibold ${negative ? "text-red-600" : "text-text"}`}>{formatPrice(value)}</span>
        </div>
      ))}
    </section>
  );
}

function Loading({ text }) {
  return (
    <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-text-muted">
      <Loader2 size={20} className="animate-spin" />
      {text}
    </div>
  );
}

export default function Reconciliation() {
  const { showToast } = useToast();
  const getProduct = useProductLookup();
  const activeId = useRef(null);

  const [groups, setGroups] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [loadingGroups, setLoadingGroups] = useState(true);

  const [selected, setSelected] = useState(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const [notes, setNotes] = useState("");
  const [finalizing, setFinalizing] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const productOf = (group) => getProduct(group, group?.id);

  const loadGroups = useCallback(async () => {
    setLoadingGroups(true);
    try {
      setGroups((await adminOpsService.getGroups()).data?.groups || []);
    } catch (error) {
      showToast(getErrorMessage(error), "error");
    } finally {
      setLoadingGroups(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  const filtered = groups.filter(
    (group) =>
      (statusFilter === "all" || group.status === statusFilter) &&
      [group.name, productOf(group).name, group.status].join(" ").toLowerCase().includes(search.trim().toLowerCase())
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const shown = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const countOf = (status) => groups.filter((group) => group.status === status).length;

  // The ref check stops a slow response from showing under another group.
  const loadPreview = async (id) => {
    setLoadingPreview(true);
    try {
      const response = await adminOpsService.preview(id);
      if (activeId.current === id) setPreview(response.data);
      return true;
    } catch (error) {
      if (activeId.current === id) {
        setPreview(null);
        showToast(getErrorMessage(error), "error");
      }
      return false;
    } finally {
      if (activeId.current === id) setLoadingPreview(false);
    }
  };

  const loadHistory = async (id) => {
    setLoadingHistory(true);
    setHistoryError(false);
    try {
      const response = await adminOpsService.getHistory(id);
      if (activeId.current === id) setHistory(response.data?.reconciliations || []);
    } catch (error) {
      if (activeId.current === id) {
        setHistory([]);
        setHistoryError(true);
        showToast(getErrorMessage(error), "error");
      }
    } finally {
      if (activeId.current === id) setLoadingHistory(false);
    }
  };

  const openGroup = (group) => {
    activeId.current = group.id;
    setSelected(group);
    setActiveTab("overview");
    setPreview(null);
    setHistory([]);
    setNotes("");
    loadPreview(group.id);
    loadHistory(group.id);
  };

  const closeGroup = () => {
    if (finalizing) return;
    activeId.current = null;
    setSelected(null);
    setShowConfirm(false);
  };

  const refreshPreview = async () => {
    const [ok] = await Promise.all([loadPreview(selected.id), loadHistory(selected.id)]);
    if (ok) showToast("Reconciliation preview refreshed.", "success");
  };

  const handleFinalize = async () => {
    if (!selected || finalizing) return;
    setFinalizing(true);
    try {
      await adminOpsService.finalize(selected.id, notes.trim() || null);
      showToast("Reconciliation finalized successfully.", "success");
      setShowConfirm(false);
      setNotes("");
      await Promise.all([loadPreview(selected.id), loadHistory(selected.id)]);
    } catch (error) {
      showToast(getErrorMessage(error), "error");
    } finally {
      setFinalizing(false);
    }
  };

  const totals = preview?.totals || {};
  const balance = Number(totals.balance || 0);
  const refunds = preview?.refunds || [];
  const issues = [
    ["Refunds waiting to be paid", totals.refunds_pending],
    ["Still owed by members", totals.outstanding_from_members],
    ["Unpaid delivery fees", totals.delivery_fees_outstanding],
    ["Delivery fees to pay back", totals.delivery_fee_refunds_due],
    ["Group shortfall", balance < 0 ? Math.abs(balance) : 0],
  ].filter(([, amount]) => Number(amount || 0) > 0);
  const pendingPayments = preview?.counts?.pending_payments || 0;

  const reconciliationLabel = loadingHistory ? "Checking status..." : historyError ? "Status unavailable" : history.length ? "Previously reconciled" : "Not yet reconciled";
  const reconciliationStyle = loadingHistory || historyError ? "bg-gray-100 text-gray-600" : history.length ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700";

  const columns = [
    { key: "group", label: "Group", render: (group) => (
      <div className="flex items-center gap-3 text-left">
        <ProductThumb product={productOf(group)} />
        <div className="min-w-0">
          <p className="max-w-xs truncate font-bold">{group.name}</p>
          <p className={`mt-0.5 max-w-xs truncate text-xs ${mutedCell}`}>{productOf(group).name}</p>
        </div>
      </div>
    ) },
    { key: "status", label: "Status", render: (group) => <StatusBadge status={group.status} /> },
    { key: "actions", label: "Action", headerClassName: "text-right", cellClassName: "text-right", render: (group) => (
      <button type="button" title="Review finances" aria-label="Review finances"
        onClick={(event) => { event.stopPropagation(); openGroup(group); }}
        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-stone-100 group-hover/row:text-white group-hover/row:hover:bg-white/20">
        <Eye size={19} />
      </button>
    ) },
  ];

  const product = selected ? productOf(selected) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-text sm:text-3xl">Reconciliation</h1>
          <p className="mt-1 text-sm text-text-muted">Review each group's sales, payments and refunds, and save the report.</p>
        </div>
        <button type="button" onClick={loadGroups} disabled={loadingGroups}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50">
          <RefreshCw size={17} className={loadingGroups ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Groups" value={loadingGroups ? "..." : groups.length} description="All purchasing groups" icon={ShoppingBag} />
        <StatCard label="Open" value={loadingGroups ? "..." : countOf("open")} description="Still collecting payments" icon={PackageCheck} />
        <StatCard label="Completed" value={loadingGroups ? "..." : countOf("completed")} description="Fully paid groups" icon={CheckCircle2} />
        <StatCard label="Cancelled" value={loadingGroups ? "..." : countOf("cancelled")} description="Cancelled groups" icon={Ban} />
      </div>

      <section className="space-y-5 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6">
        <div className="flex gap-6 overflow-x-auto border-b border-line">
          {statusTabs.map((tab) => (
            <button key={tab.value} type="button" onClick={() => { setStatusFilter(tab.value); setPage(1); }}
              className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-semibold transition-colors ${statusFilter === tab.value ? "border-primary-dark text-primary-dark" : "border-transparent text-text-muted hover:text-primary"}`}>
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <input type="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search by group or product..."
            className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-primary" />
        </div>

        <Table columns={columns} data={shown} loading={loadingGroups} onRowClick={openGroup}
          emptyMessage={
            <div className="flex flex-col items-center gap-2">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary"><ShoppingBag size={26} /></span>
              <p className="font-bold text-text">No groups found</p>
              <p className="max-w-sm text-sm text-text-muted">{search ? "Try another search term." : "Groups available for reconciliation will appear here."}</p>
            </div>
          } />

        {!loadingGroups && filtered.length > 0 && (
          <div className="flex flex-col gap-3 text-sm text-text-muted sm:flex-row sm:items-center sm:justify-between">
            <p>Showing {(safePage - 1) * PAGE_SIZE + 1}-{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length}</p>
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Previous page" onClick={() => setPage(safePage - 1)} disabled={safePage <= 1} className={pageButton}><ChevronLeft size={18} /></button>
              <span className="px-2 font-semibold">Page {safePage} of {totalPages}</span>
              <button type="button" aria-label="Next page" onClick={() => setPage(safePage + 1)} disabled={safePage >= totalPages} className={pageButton}><ChevronRight size={18} /></button>
            </div>
          </div>
        )}
      </section>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-5"
          onMouseDown={(event) => event.target === event.currentTarget && closeGroup()}>
          <div className="my-auto flex max-h-[95vh] w-full max-w-5xl animate-fade-up flex-col overflow-hidden rounded-3xl border border-line bg-cream shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <ProductThumb product={product} size="h-12 w-12" />
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-extrabold text-text">{selected.name}</h2>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <p className="truncate text-xs text-text-muted">{product.name}</p>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${reconciliationStyle}`}>{reconciliationLabel}</span>
                  </div>
                </div>
              </div>
              <button type="button" onClick={closeGroup} aria-label="Close" className="shrink-0 rounded-lg p-2 text-text-muted transition hover:bg-blush hover:text-primary"><X size={20} /></button>
            </div>

            <div className="flex shrink-0 gap-6 overflow-x-auto border-b border-line px-5 sm:px-6">
              {[["overview", "Financial overview"], ["refunds", `Refunds (${refunds.length})`], ["finalize", "Finalize"], ["history", `History (${history.length})`]].map(([value, label]) => (
                <button key={value} type="button" onClick={() => setActiveTab(value)}
                  className={`-mb-px whitespace-nowrap border-b-2 py-3 text-sm font-semibold transition-colors ${activeTab === value ? "border-primary-dark text-primary-dark" : "border-transparent text-text-muted hover:text-primary"}`}>
                  {label}
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
              {activeTab === "history" ? (
                loadingHistory ? <Loading text="Loading history..." /> : historyError ? (
                  <p className="py-12 text-center text-sm text-text-muted">History could not be loaded. Use Refresh preview to try again.</p>
                ) : history.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line bg-white py-12 text-center">
                    <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary"><History size={26} /></span>
                    <p className="mt-3 font-bold text-text">No records yet</p>
                    <p className="mt-1 text-sm text-text-muted">Finalized reconciliations will appear here.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {history.map((record) => (
                      <div key={record.id} className="rounded-2xl border border-line bg-white p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h4 className="font-extrabold text-text">Revision {record.revision}{record.legacy && " (old group order)"}</h4>
                            <p className="mt-1 text-xs text-text-muted">Finalized {formatDate(record.finalized_at)}</p>
                          </div>
                          <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-700">Finalized</span>
                        </div>
                        <div className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-4 lg:grid-cols-5">
                          {[["Member payments", record.totals.confirmed_payments], ["Refunds paid", record.totals.refunds_paid], ["Refunds waiting", record.totals.refunds_pending], ["Net collected", record.totals.net_collected], ["Balance", record.totals.balance]].map(([label, value]) => (
                            <div key={label}>
                              <p className="text-xs text-text-muted">{label}</p>
                              <p className="mt-1 text-sm font-bold text-text">{formatPrice(value)}</p>
                            </div>
                          ))}
                        </div>
                        {record.notes && <p className="mt-4 whitespace-pre-line rounded-xl border border-line bg-cream p-3 text-sm text-text-muted">{record.notes}</p>}
                      </div>
                    ))}
                  </div>
                )
              ) : loadingPreview ? <Loading text="Calculating reconciliation..." /> : !preview ? (
                <p className="py-12 text-center text-sm text-text-muted">No reconciliation preview is available for this group.</p>
              ) : activeTab === "overview" ? (
                <div className="space-y-5">
                  <div className="grid gap-3 md:grid-cols-3">
                    <SummaryCard label="Group balance" value={formatPrice(balance)} description={balance >= 0 ? "Held after refunds" : "Group shortfall"} icon={balance >= 0 ? TrendingUp : TrendingDown} />
                    <SummaryCard label="Net collected" value={formatPrice(totals.net_collected)} description="Payments less refunds paid" icon={Wallet} />
                    <SummaryCard label="Refunds waiting" value={formatPrice(totals.refunds_pending)} description="Approved, not yet paid" icon={AlertCircle} />
                  </div>
                  <div className="grid gap-5 lg:grid-cols-2">
                    <AmountSection title="Member finances" icon={Wallet} rows={[
                      ["Value of active memberships", totals.expected_sales],
                      ["Confirmed member payments", totals.confirmed_payments],
                      ["Refunds paid", totals.refunds_paid, true],
                      ["Refunds waiting to be paid", totals.refunds_pending, true],
                      ["Still owed by members", totals.outstanding_from_members],
                    ]} />
                    <AmountSection title="Delivery fees" icon={ShoppingBag} rows={[
                      ["Delivery fees collected", totals.delivery_fees_collected],
                      ["Delivery fees unpaid", totals.delivery_fees_outstanding],
                      ["Delivery fees to pay back", totals.delivery_fee_refunds_due, true],
                    ]} />
                  </div>
                  <AmountSection title="Reconciliation result" icon={FileCheck} rows={[
                    ["Net collected", totals.net_collected],
                    ["Group balance", balance, balance < 0],
                  ]} />
                </div>
              ) : activeTab === "refunds" ? (
                refunds.length === 0 ? (
                  <p className="py-12 text-center text-sm text-text-muted">No refunds have been made for this group.</p>
                ) : (
                  <div className="space-y-3">
                    {refunds.map((refund) => (
                      <div key={refund.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4">
                        <div className="min-w-0">
                          <PersonCell
                            person={{ full_name: refund.member, profile_picture_url: refund.member_profile_picture_url }}
                            subtitle={[
                              readable(refund.reason) || "refund",
                              refund.date,
                              refund.status === "confirmed" && readable(refund.method),
                              refund.status === "confirmed" && refund.reference,
                            ].filter(Boolean).join(" · ")}
                            details={[["Group", preview?.group?.name]]}
                          />
                        </div>
                        <div className="flex items-center gap-3">
                          <StatusBadge status={refund.status} />
                          <strong className="text-text">{formatPrice(refund.amount)}</strong>
                        </div>
                      </div>
                    ))}
                    <p className="flex items-center gap-2 text-xs text-text-muted"><Banknote size={14} /> Refunds are paid on the Withdrawals page.</p>
                  </div>
                )
              ) : (
                <div className="space-y-4">
                  {issues.length > 0 || pendingPayments > 0 ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                      <div className="flex items-start gap-3">
                        <AlertCircle className="mt-0.5 shrink-0 text-amber-700" size={20} />
                        <div className="flex-1">
                          <h3 className="font-bold text-amber-900">Outstanding financial issues</h3>
                          <p className="mt-1 text-sm text-amber-800">Please review these before finalizing.</p>
                          <div className="mt-3 space-y-2">
                            {issues.map(([label, amount]) => (
                              <div key={label} className="flex justify-between gap-3 text-sm">
                                <span className="text-amber-900">{label}</span>
                                <strong className="text-amber-900">{formatPrice(amount)}</strong>
                              </div>
                            ))}
                            {pendingPayments > 0 && <p className="text-sm text-amber-900">{pendingPayments} payment(s) still waiting for verification.</p>}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 p-4">
                      <CheckCircle2 className="shrink-0 text-green-700" size={20} />
                      <p className="text-sm font-semibold text-green-800">No outstanding financial issues were found.</p>
                    </div>
                  )}
                  <p className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">
                    Finalizing saves the report. It does not pay refunds, collect fees or settle a shortfall.
                  </p>
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-text">Reconciliation notes (optional)</label>
                    <textarea rows={4} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Add notes about this reconciliation..."
                      className="w-full resize-none rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary" />
                    <p className="mt-1 text-right text-xs text-text-muted">{notes.length}/1000</p>
                  </div>
                  <div className="flex justify-end">
                    <button type="button" onClick={() => setShowConfirm(true)} className={primaryButton}><FileCheck size={17} /> Finalize reconciliation</button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-col-reverse gap-3 border-t border-line px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button type="button" onClick={closeGroup} className={secondaryButton}>Close</button>
              <button type="button" onClick={refreshPreview} disabled={loadingPreview || loadingHistory || finalizing} className={primaryButton}>
                <RefreshCw size={16} className={loadingPreview ? "animate-spin" : ""} /> Refresh preview
              </button>
            </div>
          </div>
        </div>
      )}

      {showConfirm && selected && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-5"
          onMouseDown={(event) => event.target === event.currentTarget && !finalizing && setShowConfirm(false)}>
          <div className="my-auto w-full max-w-md animate-fade-up rounded-3xl border border-line bg-cream shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="font-extrabold text-text">Finalize reconciliation?</h2>
              <button type="button" onClick={() => setShowConfirm(false)} disabled={finalizing} aria-label="Close" className="rounded-lg p-2 text-text-muted hover:bg-blush disabled:opacity-50"><X size={20} /></button>
            </div>
            <div className="space-y-4 p-5">
              <div className="flex items-center gap-4 rounded-xl border border-line bg-white p-4">
                <ProductThumb product={product} size="h-16 w-16" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-text">{selected.name}</p>
                  <p className="truncate text-xs text-text-muted">{product.name}</p>
                </div>
              </div>
              <p className="text-sm text-text-muted">The current figures will be saved as a new reconciliation revision.</p>
              {issues.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <p className="mb-2 text-sm font-bold text-amber-900">Please note these outstanding issues:</p>
                  {issues.map(([label, amount]) => (
                    <div key={label} className="flex justify-between gap-3 py-1 text-sm">
                      <span className="text-amber-800">{label}</span>
                      <strong className="text-amber-900">{formatPrice(amount)}</strong>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => setShowConfirm(false)} disabled={finalizing} className={secondaryButton}>Cancel</button>
                <button type="button" onClick={handleFinalize} disabled={finalizing || !preview} className={primaryButton}>
                  {finalizing && <Loader2 size={17} className="animate-spin" />}
                  {finalizing ? "Finalizing..." : "Confirm and finalize"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
