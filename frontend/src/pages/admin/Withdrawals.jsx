import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Banknote, CheckCircle2, ChevronLeft, ChevronRight, Clock, Layers, LogOut, RefreshCw, Search, X,
} from "lucide-react";

import withdrawalService from "../../services/withdrawalService";
import settlementService from "../../services/settlementService";
import resolutionService from "../../services/resolutionService";
import { useToast } from "../../context/ToastContext";
import Table from "../../components/ui/Table";
import PersonCell from "../../components/common/PersonCell";
import ProductThumb from "../../components/ui/ProductThumb";
import useProductLookup from "../../hooks/useProductLookup";

const LIMIT = 10;
const TABS = [
  ["all", "All requests"],
  ["overdue", "Overdue replacements"],
  ["resolutions", "Group resolutions"],
  ["refunds", "Refunds"],
];
const BADGES = {
  requested: "bg-blue-100 text-blue-700",
  rejected: "bg-red-100 text-red-700",
  awaiting_replacement: "bg-amber-100 text-amber-700",
  completed: "bg-green-100 text-green-700",
  cancelled: "bg-gray-100 text-gray-600",
  pending: "bg-amber-100 text-amber-700",
  confirmed: "bg-green-100 text-green-700",
  pending_admin_review: "bg-blue-100 text-blue-700",
  info_requested: "bg-amber-100 text-amber-700",
  reduction_approved: "bg-green-100 text-green-700",
};
const LABELS = { pending: "To pay", confirmed: "Paid", confirmed_refund: "Paid" };
const KIND_LABELS = {
  withdrawal: "Withdrawal",
  balance: "Additional balance",
  surplus: "Surplus",
  shortfall: "Shortfall",
  other: "Other",
};

const mutedCell = "text-text-muted transition-colors group-hover/row:text-white/80";
const inputClass = "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary";
const secondaryButton = "inline-flex items-center justify-center gap-2 rounded-xl border border-line px-5 py-3 text-sm font-semibold text-text transition hover:bg-white disabled:opacity-50";
const primaryButton = "inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
const pageButton = "flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-blush hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent";

const money = (value) =>
  `₦${Number(value || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })
    : "—";
};
const readable = (value) => String(value || "").replaceAll("_", " ");
const errorText = (error) => error?.response?.data?.message || error?.message || "Something went wrong. Please try again.";
const todayInLagos = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
const refundList = (response) => response?.data?.refunds || [];

function Badge({ status }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold capitalize ${BADGES[status] || "bg-gray-100 text-gray-600"}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {LABELS[status] || readable(status)}
    </span>
  );
}

// Same stat card as the other admin pages.
function StatCard({ label, value, description, icon: Icon }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-primary-dark/15 bg-cream p-5 shadow-md transition duration-200 hover:-translate-y-0.5 hover:border-primary-dark hover:bg-primary-dark hover:shadow-lg hover:shadow-primary-dark/25">
      <Icon aria-hidden="true" strokeWidth={2.2} className="pointer-events-none absolute -bottom-5 -right-3 h-24 w-24 text-primary opacity-[0.07] transition duration-200 group-hover:text-white group-hover:opacity-10" />
      <div className="relative flex items-start justify-between gap-3">
        <h3 className="text-base font-bold text-text transition-colors group-hover:text-white">{label}</h3>
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-dark text-white shadow-sm transition-colors group-hover:bg-white group-hover:text-primary-dark">
          <Icon size={22} />
        </span>
      </div>
      <div className="relative mt-3">
        <p className="text-3xl font-extrabold leading-none text-text transition-colors group-hover:text-white">{value}</p>
        <p className="mt-2 text-sm text-text-muted transition-colors group-hover:text-white/75">{description}</p>
      </div>
    </div>
  );
}

function Modal({ title, subtitle, product, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-5"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" className="my-auto w-full max-w-2xl animate-fade-up overflow-hidden rounded-3xl border border-line bg-cream shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {product && <ProductThumb product={product} size="h-12 w-12" />}
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold text-text">{title}</h2>
              <p className="truncate text-xs text-text-muted">{subtitle}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="shrink-0 rounded-lg p-2 text-text-muted hover:bg-blush hover:text-primary">
            <X size={20} />
          </button>
        </div>
        <div className="max-h-[72vh] space-y-5 overflow-y-auto p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

function Block({ title, rows }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-4">
      <h3 className="mb-3 font-extrabold text-text">{title}</h3>
      <dl className="grid grid-cols-2 gap-4">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</dt>
            <dd className="mt-1 break-words text-sm font-semibold text-text">{value || "—"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// Money the member sent that nobody has verified yet. It is not in the refund
// until an admin verifies it on the Contributions page.
function PendingPaymentsNotice({ count, total }) {
  if (!count) return null;
  return (
    <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
      This member has {count} payment{count === 1 ? "" : "s"} ({money(total)}) waiting for verification.{" "}
      <Link to="/admin/contributions" className="font-bold underline">Verify or reject them on Contributions</Link>
      {" "}first. Verified money is added to the refund automatically, and the refund cannot be marked paid until then.
    </p>
  );
}

// Figures come from the backend. Nothing is recalculated here.
function Breakdown({ breakdown }) {
  if (!breakdown) return null;
  const rows = [
    ["Original eligible refund", money(breakdown.original_eligible), ""],
    ["Withdrawal penalty", `-${money(breakdown.penalty)}`, "text-red-600"],
    ["Final amount payable", money(breakdown.final_payable), "font-extrabold text-primary-dark"],
  ];
  return (
    <section className="rounded-2xl border border-line bg-white p-4">
      <h3 className="mb-3 font-extrabold text-text">Refund breakdown</h3>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-text-muted">
            <th className="pb-2 font-semibold">Description</th>
            <th className="pb-2 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, value, extra], index) => (
            <tr key={label} className={index === rows.length - 1 ? "border-t border-line" : ""}>
              <td className={`py-2 ${extra}`}>{label}</td>
              <td className={`py-2 text-right font-semibold ${extra}`}>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Account({ account, children }) {
  const missing = !(account?.bank_name && account?.account_name && account?.account_number);
  return (
    <div className="space-y-3">
      <Block title="Refund account" rows={missing
        ? [["Account", "The member has not added complete bank details yet."]]
        : [["Bank", account.bank_name], ["Account name", account.account_name], ["Account number", account.account_number]]} />
      {children}
    </div>
  );
}

// Paid refunds whose member is still owed money. Figures come from the backend.
function OutstandingPanel({ items, run, onChanged }) {
  const [busyId, setBusyId] = useState(null);
  if (!items.length) return null;

  return (
    <section className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
      <div>
        <h3 className="font-extrabold text-amber-900">Outstanding balances after a paid refund</h3>
        <p className="mt-1 text-sm text-amber-800">
          These members were already refunded but are still owed more. Creating a refund adds the extra amount to To Pay. The paid refund is not changed.
        </p>
      </div>
      {items.map((item) => (
        <div key={item.withdrawal_id} className="space-y-3 rounded-xl border border-amber-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold text-text">{item.member_name} · {item.group_name}</p>
            <p className="text-sm font-extrabold text-primary-dark">{money(item.additional_owed)} still owed</p>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {[
              ["Originally eligible", money(item.original_eligible)],
              ["Penalty kept", money(item.penalty)],
              ["Already paid", money(item.already_paid)],
              ["Additional owed", money(item.additional_owed)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</dt>
                <dd className="mt-1 font-semibold text-text">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-text-muted">{item.reason}</p>
          <button type="button" disabled={busyId === item.withdrawal_id} className={primaryButton}
            onClick={async () => {
              setBusyId(item.withdrawal_id);
              await run(() => settlementService.createOutstandingRefund(item.withdrawal_id), onChanged);
              setBusyId(null);
            }}>
            {busyId === item.withdrawal_id ? "Creating..." : "Create refund for balance"}
          </button>
        </div>
      ))}
    </section>
  );
}

// The only place a refund is paid and recorded.
function RefundForm({ refund, onDone, run }) {
  const [method, setMethod] = useState("bank_transfer");
  const [reference, setReference] = useState("");
  const [paymentDate, setPaymentDate] = useState(todayInLagos());
  const [busy, setBusy] = useState(false);

  return (
    <form className="space-y-3 rounded-2xl border border-line bg-white p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        await run(
          () => settlementService.confirmRefund(refund.id, {
            method,
            reference: reference.trim() || null,
            payment_date: paymentDate,
          }),
          onDone
        );
        setBusy(false);
      }}>
      <p className="text-sm font-semibold text-primary-dark">
        Send {money(refund.amount)} first, then mark it as refunded. The member is notified.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-semibold uppercase tracking-wide text-text-muted">
          Payment method
          <select value={method} onChange={(e) => setMethod(e.target.value)} className={`${inputClass} mt-1 normal-case`} aria-label="Method">
            <option value="bank_transfer">Bank transfer</option>
            <option value="cash">Cash</option>
            <option value="pos">POS</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label className="block text-xs font-semibold uppercase tracking-wide text-text-muted">
          Date the money was sent
          <input type="date" required max={todayInLagos()} value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className={`${inputClass} mt-1`} />
        </label>
      </div>
      <input value={reference} maxLength={80} onChange={(e) => setReference(e.target.value)} className={inputClass} placeholder="Reference (optional)" />
      <button type="submit" disabled={busy || !paymentDate} className={primaryButton}>
        {busy ? "Saving..." : "Mark as refunded"}
      </button>
    </form>
  );
}

function WithdrawalModal({ id, product, onClose, onChanged, run }) {
  const [d, setD] = useState(null);
  const [penalty, setPenalty] = useState("");
  const [note, setNote] = useState("");
  const [days, setDays] = useState("3");

  const load = useCallback(async () => {
    const response = await settlementService.getDetail(id);
    setD(response.data);
    setPenalty(String(response.data.suggested_penalty));
  }, [id]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  if (!d) return <Modal title="Withdrawal details" subtitle="Loading..." onClose={onClose}>{null}</Modal>;

  const net = Number(d.money.net_paid);
  const deduct = Number(penalty || 0);
  const after = async () => {
    await load();
    await onChanged();
  };
  const decide = (decision) =>
    run(() => settlementService.review(id, { decision, penalty_amount: deduct, note: note.trim() || null }), after);

  return (
    <Modal title="Withdrawal details" subtitle={`Request #${id} · ${d.member.name} · ${d.group.name}`} product={product} onClose={onClose}>
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4">
        <div>
          <p className="text-sm font-semibold text-text-muted">Refund to the member</p>
          <p className="mt-1 text-2xl font-extrabold text-primary-dark">
            {money(d.status === "requested" ? Math.max(net - deduct, 0) : d.refund_amount)}
          </p>
        </div>
        <Badge status={d.status} />
      </div>

      <Block title="Money" rows={[
        ["Amount due", money(d.money.amount_due)],
        ["Confirmed payments", money(d.money.confirmed_payments)],
        ["Confirmed refunds", money(d.money.confirmed_refunds)],
        ["Net paid", money(net)],
        ["Awaiting verification", money(d.money.pending_payments)],
        ["Withdrew after full group payment", d.after_full_payment ? "Yes" : "No"],
        ["Penalty kept", money(d.status === "requested" ? deduct : d.penalty)],
      ]} />

      <Block title="Request" rows={[
        ["Member", d.member.name], ["Phone", d.member.phone], ["Email", d.member.email],
        ["Replacement deadline", day(d.replacement_deadline)],
        ["Reason", d.reason], ["Decision note", d.decision_note],
      ]} />

      <Account account={d.account} />

      <PendingPaymentsNotice count={d.money.pending_payments_count} total={d.money.pending_payments} />

      {d.status === "requested" && (
        <div className="space-y-3">
          {d.after_full_payment ? (
            <label className="block text-sm font-semibold text-text">
              Penalty to deduct (₦). The group rule is {money(d.suggested_penalty)}.
              <input type="number" min="0" step="0.01" max={net} value={penalty} onChange={(e) => setPenalty(e.target.value)} className={inputClass} />
            </label>
          ) : (
            <p className="rounded-xl bg-blush p-3 text-sm text-primary-dark">
              The group had not been fully paid, so no penalty applies.
            </p>
          )}
          {net <= 0 && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
              This member has no confirmed payments, so no refund will exist yet. Payments waiting for verification stay pending. Once you verify them, the refund is created for you and appears under Refunds, To pay.
            </p>
          )}
          <textarea value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} rows={3} className={`${inputClass} resize-none`}
            placeholder="Note (required to reject, or if the penalty differs from the rule)" />
          <p className="text-xs text-text-muted">
            Approving starts the replacement period and creates the refund above. The member is told to expect it.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
            <button type="button" className={secondaryButton} onClick={() => decide("reject")}>Reject</button>
            <button type="button" className={primaryButton} onClick={() => decide("approve")}>Approve withdrawal</button>
          </div>
        </div>
      )}

      {d.refunds.map((refund) =>
        refund.status === "pending" ? (
          <div key={refund.id} className="space-y-5">
            <Breakdown breakdown={refund.breakdown} />
            <RefundForm refund={refund} run={run} onDone={after} />
          </div>
        ) : (
          <Block key={refund.id} title="Refund paid" rows={[
            ["Amount", money(refund.amount)], ["Method", readable(refund.method)],
            ["Payment date", day(refund.payment_date)], ["Reference", refund.reference],
          ]} />
        )
      )}

      {d.status === "awaiting_replacement" && (
        <form className="space-y-3 rounded-2xl border border-line bg-white p-4"
          onSubmit={(event) => {
            event.preventDefault();
            run(() => withdrawalService.extendDeadline(id, Number(days), note.trim()), after);
          }}>
          <h3 className="font-extrabold text-text">Give the group more time to find a replacement</h3>
          <input type="number" min="1" max="30" required value={days} onChange={(e) => setDays(e.target.value)} className={inputClass} aria-label="Extra days" />
          <button type="submit" className={secondaryButton}>Extend deadline</button>
        </form>
      )}
    </Modal>
  );
}

function ResolutionModal({ id, onClose, onChanged, run }) {
  const [d, setD] = useState(null);
  const [note, setNote] = useState("");

  const load = useCallback(async () => setD((await resolutionService.get(id)).data), [id]);
  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  if (!d) return <Modal title="Resolution" subtitle="Loading..." onClose={onClose}>{null}</Modal>;

  const after = async () => {
    await load();
    await onChanged();
  };
  const decide = (action) => run(() => resolutionService.review(id, { action, note: note.trim() || null }), after);
  const open = ["pending_admin_review", "info_requested"].includes(d.status);

  return (
    <Modal title={d.reference} subtitle={`${d.member.name} · ${d.group.name}`} onClose={onClose}>
      <Badge status={d.status} />
      <Block title="Group" rows={[
        ["Product", d.group.product], ["Group price", money(d.group.group_price)],
        ["Quantity", `${d.original_quantity} to ${d.original_quantity - d.member_quantity}`],
        ["Value", `${money(d.group.current_value)} to ${money(d.group.new_value)}`],
      ]} />
      <Block title="Leader’s request" rows={[
        ["Submitted by", d.submitted_by_name], ["Reason for leaving", d.member.reason], ["Explanation", d.explanation],
        ["Net paid", money(d.money.net_paid)], ["Refund", d.refund_pending ? "Still to be paid" : "Settled"],
      ]} />
      {d.orders_in_group > 0 && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">This group has {d.orders_in_group} order(s). Check them first.</p>
      )}
      {open && (
        <div className="space-y-3">
          <textarea value={note} maxLength={500} rows={3} onChange={(e) => setNote(e.target.value)} className={`${inputClass} resize-none`}
            placeholder="Note (required to reject or ask for information)" />
          <div className="flex flex-wrap gap-3">
            <button type="button" className={primaryButton} onClick={() => decide("approve")}>Approve quantity reduction</button>
            <button type="button" className={secondaryButton} onClick={() => decide("info")}>Ask for information</button>
            <button type="button" className={secondaryButton} onClick={() => decide("reject")}>Reject</button>
          </div>
        </div>
      )}
    </Modal>
  );
}

function RefundModal({ refund, onClose, onChanged, run }) {
  const [fresh, setFresh] = useState(null);
  const [loadingFresh, setLoadingFresh] = useState(false);
  const [asking, setAsking] = useState(false);

  // Always show the latest bank details, not the copy from when the list loaded.
  const reload = useCallback(async () => {
    setLoadingFresh(true);
    try {
      setFresh((await settlementService.getRefund(refund.id)).data?.refund || null);
    } catch {
      // The row from the list stays on screen.
    } finally {
      setLoadingFresh(false);
    }
  }, [refund.id]);

  useEffect(() => {
    reload();
  }, [reload]);

  const current = fresh || refund;
  const isWithdrawal = current.kind === "withdrawal";
  const detailsMissing = !(current.account?.bank_name && current.account?.account_name && current.account?.account_number);
  const requestType = detailsMissing ? "missing" : "correction";

  const ask = async () => {
    setAsking(true);
    await run(() => settlementService.requestBankDetails(current.id, requestType), async () => {});
    setAsking(false);
  };

  return (
    <Modal title={`Refund ${money(current.amount)}`} subtitle={`${current.groupMember?.full_name} · ${current.groupMember?.group?.name}`} onClose={onClose}>
      <Badge status={current.status} />

      {current.status === "pending" && (
        <PendingPaymentsNotice count={current.pending_payments?.count} total={current.pending_payments?.total} />
      )}

      <Block title="Refund" rows={[
        ["Member", current.groupMember?.full_name], ["Phone", current.groupMember?.phone],
        ["Group", current.groupMember?.group?.name],
        ["Type", KIND_LABELS[current.kind] || readable(current.reason)],
        ["Created", day(current.createdAt)],
        ...(current.kind === "balance" ? [["Why", current.notes]] : []),
        ...(current.status === "confirmed"
          ? [["Method", readable(current.method)], ["Payment date", day(current.payment_date)], ["Reference", current.reference]]
          : []),
      ]} />

      {isWithdrawal && <Breakdown breakdown={current.breakdown} />}

      <Account account={current.account}>
        {current.status === "pending" && (
          <div className="flex flex-col gap-3 sm:flex-row">
            <button type="button" disabled={asking} onClick={ask} className={secondaryButton}>
              {detailsMissing ? "Request Bank Details" : "Request Bank Details Correction"}
            </button>
            <button type="button" disabled={loadingFresh} onClick={reload} className={secondaryButton}>
              <RefreshCw size={16} /> {loadingFresh ? "Refreshing..." : "Refresh bank details"}
            </button>
          </div>
        )}
      </Account>

      {current.status === "pending" && (
        <RefundForm refund={current} run={run} onDone={async () => { onClose(); await onChanged(); }} />
      )}
    </Modal>
  );
}

const memberPerson = (item) => ({
  full_name: item.groupMember?.full_name,
  profile_picture_url: item.groupMember?.user?.profile_picture_url,
});

export default function Withdrawals() {
  const { showToast } = useToast();
  const getProduct = useProductLookup();

  const [tab, setTab] = useState("all");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 0 });
  const [counts, setCounts] = useState({ resolutions: 0, refunds: 0 });
  const [outstanding, setOutstanding] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(null);

  const productOf = (item) => getProduct(item?.groupMember?.group, item?.groupMember?.group_id);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === "resolutions") {
        setRows((await resolutionService.list(status)).data || []);
      } else if (tab === "refunds") {
        // One request, then read the list from the stored response.
        const response = await settlementService.listRefunds(status || "pending");
        setRows(refundList(response));
      } else {
        const params = { page, limit: LIMIT, ...(tab === "all" && status ? { status } : {}) };
        const response = tab === "overdue" ? await withdrawalService.getOverdue(params) : await withdrawalService.getAll(params);
        setRows(response?.data?.withdrawals || []);
        setPagination(response?.data?.pagination || { total: 0, totalPages: 0 });
      }
    } catch (error) {
      showToast(errorText(error), "error");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [tab, status, page, showToast]);

  const loadCounts = useCallback(async () => {
    try {
      const [resolutions, refunds] = await Promise.all([
        resolutionService.list("pending_admin_review"),
        settlementService.listRefunds("pending"),
      ]);
      setCounts({ resolutions: (resolutions.data || []).length, refunds: refundList(refunds).length });
    } catch {
      // The cards stay at their last value.
    }
  }, []);

  const loadOutstanding = useCallback(async () => {
    try {
      const response = await settlementService.listOutstanding();
      setOutstanding(response?.data?.balances || []);
    } catch {
      setOutstanding([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    loadCounts();
  }, [loadCounts]);
  useEffect(() => {
    if (tab === "refunds") loadOutstanding();
  }, [tab, loadOutstanding]);

  const changed = async () => {
    await Promise.all([load(), loadCounts(), tab === "refunds" ? loadOutstanding() : Promise.resolve()]);
  };

  // Every action in this page goes through here.
  const run = async (call, after) => {
    try {
      const response = await call();
      showToast(response?.message || "Saved.", "success");
      await after();
    } catch (error) {
      showToast(errorText(error), "error");
    }
  };

  const changeTab = (next) => {
    // Clear the old tab's rows so they are never drawn with the new tab's columns.
    if (next !== tab) {
      setRows([]);
      setLoading(true);
    }
    setTab(next);
    setStatus("");
    setPage(1);
    setSearch("");
  };

  const shown = rows.filter((item) =>
    JSON.stringify([item.groupMember?.full_name, item.member?.name, item.group?.name, item.reference])
      .toLowerCase().includes(search.trim().toLowerCase())
  );

  const requestColumns = [
    { key: "member", label: "Member", render: (item) => (
      <PersonCell
        person={memberPerson(item)}
        subtitle={item.groupMember?.user?.email || item.groupMember?.phone || "No contact"}
        details={[
          ["Email", item.groupMember?.user?.email],
          ["Phone", item.groupMember?.phone || item.groupMember?.user?.phone || "Not provided"],
          ["Group", item.groupMember?.group?.name],
          ["Account", item.groupMember?.user_id ? "Registered" : "No account"],
        ]}
      />
    ) },
    { key: "group", label: "Product / group", render: (item) => (
      <div className="flex items-center gap-3 text-left">
        <ProductThumb product={productOf(item)} />
        <div className="min-w-0">
          <p className="max-w-xs truncate font-bold">{productOf(item).name}</p>
          <p className={`mt-0.5 max-w-xs truncate text-xs ${mutedCell}`}>{item.groupMember?.group?.name}</p>
        </div>
      </div>
    ) },
    { key: "requested", label: "Requested", render: (item) => <span className={mutedCell}>{day(item.requested_at)}</span> },
    { key: "status", label: "Status", render: (item) => <Badge status={item.status} /> },
    { key: "deadline", label: "Replacement deadline", render: (item) => <span className={mutedCell}>{day(item.replacement_deadline)}</span> },
  ];
  const resolutionColumns = [
    { key: "ref", label: "Request", render: (item) => <span className="font-bold">{item.reference}</span> },
    { key: "member", label: "Member", render: (item) => (
      <PersonCell
        person={{ full_name: item.member.name, profile_picture_url: item.member.profile_picture_url }}
        details={[["Phone", item.member.phone || "Not provided"], ["Group", item.group.name]]}
      />
    ) },
    { key: "group", label: "Group", render: (item) => item.group.name },
    { key: "status", label: "Status", render: (item) => <Badge status={item.status} /> },
  ];
  const refundColumns = [
    { key: "member", label: "Member", render: (item) => (
      <PersonCell
        person={memberPerson(item)}
        details={[
          ["Phone", item.groupMember?.phone || "Not provided"],
          ["Group", item.groupMember?.group?.name],
          ["Account", item.groupMember?.user_id ? "Registered" : "No account"],
        ]}
      />
    ) },
    { key: "group", label: "Group", render: (item) => item.groupMember?.group?.name },
    { key: "amount", label: "Amount", render: (item) => <span className="font-bold">{money(item.amount)}</span> },
    { key: "reason", label: "Type", render: (item) => <span className="capitalize">{KIND_LABELS[item.kind] || readable(item.reason)}</span> },
    { key: "status", label: "Status", render: (item) => <Badge status={item.status} /> },
  ];

  const filters = tab === "all"
    ? [["", "All statuses"], ["requested", "Requested"], ["awaiting_replacement", "Awaiting replacement"], ["completed", "Completed"], ["rejected", "Rejected"], ["cancelled", "Cancelled"]]
    : tab === "resolutions"
      ? [["", "All"], ["pending_admin_review", "Pending review"], ["info_requested", "More information"], ["reduction_approved", "Approved"], ["completed", "Completed"], ["rejected", "Rejected"]]
      : tab === "refunds"
        ? [["", "To pay"], ["confirmed", "Paid"], ["all", "All refunds"]]
        : null;

  const countOnPage = (value) => rows.filter((item) => item.status === value).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-text sm:text-3xl">Withdrawals</h1>
          <p className="mt-1 text-sm text-text-muted">Review requests, deduct penalties, pay refunds and settle groups.</p>
        </div>
        <button type="button" onClick={changed} className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90">
          <RefreshCw size={17} /> Refresh
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total Requests" value={tab === "all" || tab === "overdue" ? pagination.total || 0 : "—"} description="Matching the selected view" icon={LogOut} />
        <StatCard label="Pending Review" value={tab === "all" ? countOnPage("requested") : "—"} description="On this page" icon={Clock} />
        <StatCard label="Awaiting Replacement" value={tab === "all" || tab === "overdue" ? countOnPage("awaiting_replacement") : "—"} description="On this page" icon={RefreshCw} />
        <StatCard label="Group Resolutions" value={counts.resolutions} description="Waiting for your decision" icon={Layers} />
        <StatCard label="Refunds to Pay" value={counts.refunds} description="Approved, not yet paid" icon={Banknote} />
      </div>

      <section className="space-y-5 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6">
        <div className="flex gap-6 overflow-x-auto border-b border-line">
          {TABS.map(([value, label]) => (
            <button key={value} type="button" onClick={() => changeTab(value)}
              className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-semibold transition-colors ${tab === value ? "border-primary-dark text-primary-dark" : "border-transparent text-text-muted hover:text-primary"}`}>
              {label}
            </button>
          ))}
        </div>

        {tab === "refunds" && <OutstandingPanel items={outstanding} run={run} onChanged={changed} />}

        <div className={`grid gap-3 ${filters ? "md:grid-cols-[1fr_220px]" : ""}`}>
          <div className="relative">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search this page by member or group..."
              className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-primary" />
          </div>
          {filters && (
            <select value={status} aria-label="Status filter" className="rounded-xl border border-line bg-white px-3 py-3 text-sm outline-none focus:border-primary"
              onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              {filters.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          )}
        </div>

        <Table
          columns={tab === "resolutions" ? resolutionColumns : tab === "refunds" ? refundColumns : requestColumns}
          data={shown}
          loading={loading}
          emptyMessage={
            <div className="flex flex-col items-center gap-2">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary"><CheckCircle2 size={26} /></span>
              <p className="font-bold text-text">Nothing here</p>
              <p className="max-w-sm text-sm text-text-muted">Matching items will appear in this tab.</p>
            </div>
          }
          onRowClick={(item) => setOpen({ tab, item })}
        />

        {(tab === "all" || tab === "overdue") && !loading && pagination.totalPages > 1 && (
          <div className="flex items-center justify-end gap-1 text-sm text-text-muted">
            <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)} className={pageButton}><ChevronLeft size={18} /></button>
            <span className="px-2 font-semibold">Page {page} of {pagination.totalPages}</span>
            <button type="button" aria-label="Next page" disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)} className={pageButton}><ChevronRight size={18} /></button>
          </div>
        )}
      </section>

      {open && ["all", "overdue"].includes(open.tab) && (
        <WithdrawalModal id={open.item.id} product={productOf(open.item)} run={run} onChanged={changed} onClose={() => setOpen(null)} />
      )}
      {open?.tab === "resolutions" && (
        <ResolutionModal id={open.item.id} run={run} onChanged={changed} onClose={() => setOpen(null)} />
      )}
      {open?.tab === "refunds" && (
        <RefundModal refund={open.item} run={run} onChanged={changed} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}
