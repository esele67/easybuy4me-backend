import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Loader2,
  RefreshCw,
  XCircle,
} from "lucide-react";

import memberService from "../../services/memberService";
import resolutionService from "../../services/resolutionService";
import settlementService from "../../services/settlementService";
import { useToast } from "../../context/ToastContext";
import ProductThumb from "../../components/ui/ProductThumb";
import Skeleton from "../../components/ui/Skeleton";

const input = "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm";
const button = "rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white disabled:opacity-50";
const card = "space-y-4 rounded-2xl border border-white/50 bg-cream p-4 shadow-md sm:p-6";
const money = (value) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(Number(value || 0));
const day = (value) => (value ? new Date(value).toLocaleDateString("en-NG", { dateStyle: "medium" }) : "Not set");
const STATUS = {
  requested: ["Waiting for review", "bg-blue-100 text-blue-700"],
  awaiting_replacement: ["Awaiting replacement", "bg-amber-100 text-amber-700"],
  completed: ["Completed", "bg-green-100 text-green-700"],
  rejected: ["Rejected", "bg-red-100 text-red-700"],
  cancelled: ["Cancelled", "bg-gray-100 text-gray-600"],
};

const EMPTY_BANK = { bank_name: "", account_name: "", account_number: "" };

// Same stat card as the other pages.
function StatCard({ label, value, description, icon: Icon }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-primary-dark/15 bg-cream p-5 shadow-md transition duration-200 hover:-translate-y-0.5 hover:border-primary-dark hover:bg-primary-dark hover:shadow-lg hover:shadow-primary-dark/25">
      <Icon
        aria-hidden="true"
        strokeWidth={2.2}
        className="pointer-events-none absolute -bottom-5 -right-3 h-24 w-24 text-primary opacity-[0.07] transition duration-200 group-hover:text-white group-hover:opacity-10"
      />

      <div className="relative flex items-start justify-between gap-3">
        <h3 className="min-w-0 text-base font-bold text-text transition-colors duration-200 group-hover:text-white">
          {label}
        </h3>

        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-dark text-white shadow-sm transition-colors duration-200 group-hover:bg-white group-hover:text-primary-dark">
          <Icon size={22} />
        </span>
      </div>

      <div className="relative mt-3">
        <p className="text-3xl font-extrabold leading-none text-text transition-colors duration-200 group-hover:text-white">
          {value}
        </p>
        <p className="mt-2 text-sm text-text-muted transition-colors duration-200 group-hover:text-white/75">
          {description}
        </p>
      </div>
    </div>
  );
}

function Heading({ item }) {
  return (
    <div className="flex items-center gap-3">
      <ProductThumb product={{ name: item.product_name, image: item.image }} size="h-14 w-14" />
      <div className="min-w-0">
        <h3 className="truncate font-extrabold text-text">{item.product_name}</h3>
        <p className="truncate text-xs text-text-muted">{item.group_name} · {item.quantity} unit(s)</p>
      </div>
    </div>
  );
}

function BankCard() {
  const { showToast } = useToast();
  const [form, setForm] = useState(EMPTY_BANK);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;

    settlementService
      .getBank()
      .then((response) => {
        if (!active) return;

        const data = response?.data || {};
        const loaded = {
          bank_name: data.bank_name ?? "",
          account_name: data.account_name ?? "",
          account_number: data.account_number ?? "",
        };

        setForm(loaded);
        // Details already on file count as saved until the member edits them.
        setSaved(Boolean(loaded.account_number));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Editing any field means the saved details no longer match the form.
  const set = (key) => (event) => {
    setForm({ ...form, [key]: event.target.value });
    setSaved(false);
  };

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      showToast((await settlementService.saveBank(form)).message, "success");
      setSaved(true);
    } catch (error) {
      showToast(error.response?.data?.message || "Unable to save your account.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={card}>
      <h2 className="text-xl font-extrabold text-text">Refund account</h2>
      <p className="text-sm text-text-muted">Refunds are sent to this account.</p>
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-3">
        <input required value={form.bank_name} onChange={set("bank_name")} placeholder="Bank name" className={input} />
        <input required value={form.account_name} onChange={set("account_name")} placeholder="Account name" className={input} />
        <input required inputMode="numeric" maxLength={10} value={form.account_number} onChange={set("account_number")} placeholder="10-digit account number" className={input} />
        <button
          type="submit"
          disabled={busy || saved}
          aria-live="polite"
          className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition disabled:cursor-not-allowed ${
            saved
              ? "bg-green-100 text-green-700"
              : "bg-primary-dark text-white disabled:opacity-50"
          }`}
        >
          {busy ? (
            <>
              <Loader2 size={17} className="animate-spin" />
              Saving...
            </>
          ) : saved ? (
            <>
              <Check size={17} />
              Saved
            </>
          ) : (
            "Save account"
          )}
        </button>
      </form>
    </section>
  );
}

function RequestForm({ item, onDone }) {
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const penalised = item.after_full_payment;

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await memberService.requestWithdrawal(item.membership_id, reason);
      showToast(response.message, "success");
      await onDone();
    } catch (error) {
      showToast(error.response?.data?.message || "Unable to send your request.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="space-y-3 rounded-2xl border border-line bg-white p-4">
      <Heading item={item} />
      <p className="text-sm text-text-muted">
        Due {money(item.amount_due)} · Confirmed paid {money(item.amount_paid)}
        {item.cutoff_date && ` · Withdrawal cutoff ${day(item.cutoff_date)}`}
      </p>
      {!open ? (
        <button type="button" className={button} onClick={() => setOpen(true)}>Request withdrawal</button>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <ul className="list-disc space-y-1 rounded-xl bg-blush py-3 pl-8 pr-3 text-sm text-primary-dark">
            <li>You stay in the group until an admin approves your request.</li>
            <li>A replacement may take your place within {item.replacement_days} day(s) of approval.</li>
            <li>Refunds use confirmed payments only and are not automatic.</li>
            <li>
              {penalised
                ? `The whole group has paid in full, so the admin will deduct a withdrawal penalty from your refund.`
                : "No withdrawal penalty applies to this request."}
            </li>
          </ul>
          <textarea required minLength={5} maxLength={500} value={reason} className={input}
            onChange={(e) => setReason(e.target.value)} placeholder="Why are you leaving?" />
          <label className="flex gap-2 text-sm text-text">
            <input type="checkbox" required /> I understand these rules.
          </label>
          <button type="submit" disabled={busy} className={button}>Send request</button>
          <button type="button" className="ml-3 text-sm font-semibold underline" onClick={() => setOpen(false)}>
            Keep my place
          </button>
        </form>
      )}
    </article>
  );
}

export default function Withdrawals() {
  const { pathname } = useLocation();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const groupsPath = pathname.startsWith("/group-leader") ? "/group-leader/dashboard" : "/member/groups";

  const load = useCallback(async () => {
    setError("");
    try {
      setData((await resolutionService.getMyOverview()).data);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load your withdrawals.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return (
      <p className="rounded-2xl bg-red-50 p-4 text-sm text-red-700">
        {error} <button type="button" onClick={load} className="font-semibold underline">Try again</button>
      </p>
    );
  }
  if (!data) return <Skeleton className="h-96 w-full" />;

  const stats = [
    ["Total Requests", data.summary.total, "All your withdrawal requests", ClipboardList],
    ["Awaiting Review", data.summary.awaiting_review, "Waiting for an admin decision", Clock],
    ["Completed", data.summary.completed, "Successfully processed", CheckCircle2],
    ["Rejected", data.summary.rejected, "Not approved", XCircle],
  ];

  return (
    <div className="space-y-6 lg:space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-text sm:text-3xl">My Withdrawals</h1>
          <p className="mt-1 text-sm text-text-muted">Leave a group and follow your request.</p>
        </div>
        <button type="button" onClick={load} className={`inline-flex items-center justify-center gap-2 ${button}`}>
          <RefreshCw size={17} /> Refresh
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(([label, value, description, icon]) => (
          <StatCard
            key={label}
            label={label}
            value={value}
            description={description}
            icon={icon}
          />
        ))}
      </div>

      <BankCard />

      <section className={card}>
        <h2 className="text-xl font-extrabold text-text">Groups you can leave</h2>
        {data.eligible.length === 0 && (
          <p className="text-sm text-text-muted">None of your memberships can request withdrawal now.</p>
        )}
        <div className="grid gap-4 lg:grid-cols-2">
          {data.eligible.map((item) => (
            <RequestForm key={item.membership_id} item={item} onDone={load} />
          ))}
        </div>
      </section>

      <section className={card}>
        <h2 className="text-xl font-extrabold text-text">Your requests</h2>
        {data.requests.length === 0 && (
          <p className="text-sm text-text-muted">
            You have not requested a withdrawal. <Link to={groupsPath} className="font-semibold underline">View your groups</Link>
          </p>
        )}
        <div className="grid gap-4 lg:grid-cols-2">
          {data.requests.map((item) => {
            const [label, style] = STATUS[item.status];
            const expired = item.status === "awaiting_replacement" && new Date(item.replacement_deadline) < new Date();
            return (
              <article key={item.id} className="space-y-3 rounded-2xl border border-line bg-white p-4">
                <Heading item={item} />
                <span className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${style}`}>{label}</span>
                <p className="text-sm text-text">Request #{item.id}, {day(item.requested_at)}: {item.reason}</p>
                {item.decision_note && <p className="text-sm text-text-muted">Admin: {item.decision_note}</p>}
                {item.replacement_deadline && (
                  <p className="text-sm text-text-muted">Replacement deadline: {day(item.replacement_deadline)}</p>
                )}
                {expired && (
                  <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
                    The replacement period has ended. Your group leader or an admin will decide the next step.
                  </p>
                )}
                <p className="text-sm text-text">
                  Confirmed paid {money(item.amount_paid)} · Penalty {money(item.penalty)}
                </p>
                {item.refunds.length === 0 ? (
                  <p className="text-sm text-text-muted">No refund has been recorded yet.</p>
                ) : (
                  item.refunds.map((refund) => (
                    <p key={refund.id} className="text-sm font-bold text-text">
                      Refund {money(refund.amount)}: {refund.status === "confirmed" ? "paid" : "processing"}
                      {refund.reference && ` (ref. ${refund.reference})`}
                    </p>
                  ))
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}