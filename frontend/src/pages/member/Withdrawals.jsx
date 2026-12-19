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

const STYLES = `
  @keyframes wd-rise {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .wd-rise {
    animation: wd-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
    animation-delay: var(--d, 0ms);
  }
  @media (prefers-reduced-motion: reduce) {
    .wd-rise { animation: none; }
  }
`;

// text-base on mobile stops iOS from zooming into the field on focus.
const input =
  "w-full rounded-xl border border-line bg-white px-4 py-3 text-base outline-none focus:border-primary sm:text-sm";
const button =
  "rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50";
const card =
  "space-y-4 rounded-2xl border border-white/50 bg-cream p-4 shadow-md sm:p-6";
// Lists sit directly on the page on mobile and inside a cream panel from sm up.
const panel =
  "min-w-0 space-y-3 sm:space-y-4 sm:rounded-2xl sm:border sm:border-white/50 sm:bg-cream sm:p-6 sm:shadow-md";
const item =
  "min-w-0 space-y-3 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:bg-white";
const empty =
  "rounded-2xl border border-dashed border-line bg-cream p-4 text-sm text-text-muted sm:bg-white";
const sectionTitle = "text-lg font-extrabold text-text sm:text-xl";

const money = (value) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
const day = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-NG", { dateStyle: "medium" })
    : "Not set";
const STATUS = {
  requested: ["Waiting for review", "bg-blue-100 text-blue-700"],
  awaiting_replacement: ["Awaiting replacement", "bg-amber-100 text-amber-700"],
  completed: ["Completed", "bg-green-100 text-green-700"],
  rejected: ["Rejected", "bg-red-100 text-red-700"],
  cancelled: ["Cancelled", "bg-gray-100 text-gray-600"],
};

const EMPTY_BANK = { bank_name: "", account_name: "", account_number: "" };

// Same stat card as the Contributions and admin pages.
function StatCard({ label, value, description, icon: Icon, index = 0 }) {
  return (
    <div
      className="wd-rise group relative min-w-0 overflow-hidden rounded-2xl border border-primary-dark/15 bg-cream p-5 shadow-md transition duration-200 hover:-translate-y-0.5 hover:border-primary-dark hover:bg-primary-dark hover:shadow-lg hover:shadow-primary-dark/25"
      style={{ "--d": `${index * 70}ms` }}
    >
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
        <p className="break-words text-3xl font-extrabold leading-none text-text transition-colors duration-200 group-hover:text-white">
          {value}
        </p>
        <p className="mt-2 text-sm text-text-muted transition-colors duration-200 group-hover:text-white/75">
          {description}
        </p>
      </div>
    </div>
  );
}

function Tile({ label, value }) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-white p-3 sm:bg-cream">
      <p className="text-xs font-semibold text-text-muted">{label}</p>
      <p className="mt-1 break-words text-sm font-extrabold text-text">
        {value}
      </p>
    </div>
  );
}

function Heading({ item: entry }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="shrink-0">
        <ProductThumb
          product={{ name: entry.product_name, image: entry.image }}
          size="h-14 w-14"
        />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="truncate font-extrabold text-text">
          {entry.product_name}
        </h3>
        <p className="line-clamp-2 break-words text-xs text-text-muted">
          {entry.group_name} · {entry.quantity} unit(s)
        </p>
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
      showToast(
        error.response?.data?.message || "Unable to save your account.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={`min-w-0 ${card}`}>
      <div>
        <h2 className={sectionTitle}>Refund account</h2>
        <p className="mt-1 text-sm text-text-muted">
          Refunds are sent to this account.
        </p>
      </div>

      <form onSubmit={save} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <input
          required
          value={form.bank_name}
          onChange={set("bank_name")}
          placeholder="Bank name"
          autoComplete="off"
          className={input}
        />
        <input
          required
          value={form.account_name}
          onChange={set("account_name")}
          placeholder="Account name"
          autoComplete="off"
          className={input}
        />
        <input
          required
          inputMode="numeric"
          maxLength={10}
          value={form.account_number}
          onChange={set("account_number")}
          placeholder="10-digit account number"
          autoComplete="off"
          className={input}
        />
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

function RequestForm({ item: entry, onDone }) {
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const penalised = entry.after_full_payment;

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await memberService.requestWithdrawal(
        entry.membership_id,
        reason
      );
      showToast(response.message, "success");
      await onDone();
    } catch (error) {
      showToast(
        error.response?.data?.message || "Unable to send your request.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className={item}>
      <Heading item={entry} />

      <div className="grid grid-cols-2 gap-2">
        <Tile label="Amount due" value={money(entry.amount_due)} />
        <Tile label="Confirmed paid" value={money(entry.amount_paid)} />
      </div>

      {entry.cutoff_date && (
        <p className="text-xs text-text-muted">
          Withdrawal cutoff {day(entry.cutoff_date)}
        </p>
      )}

      {!open ? (
        <button
          type="button"
          className={`${button} w-full sm:w-auto`}
          onClick={() => setOpen(true)}
        >
          Request withdrawal
        </button>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <ul className="list-disc space-y-1 rounded-xl bg-blush py-3 pl-8 pr-3 text-sm text-primary-dark">
            <li>You stay in the group until an admin approves your request.</li>
            <li>
              A replacement may take your place within {entry.replacement_days}{" "}
              day(s) of approval.
            </li>
            <li>Refunds use confirmed payments only and are not automatic.</li>
            <li>
              {penalised
                ? `The whole group has paid in full, so the admin will deduct a withdrawal penalty from your refund.`
                : "No withdrawal penalty applies to this request."}
            </li>
          </ul>

          <textarea
            required
            minLength={5}
            maxLength={500}
            rows={3}
            value={reason}
            className={input}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why are you leaving?"
          />

          <label className="flex items-start gap-2 text-sm text-text">
            <input
              type="checkbox"
              required
              className="mt-0.5 h-4 w-4 shrink-0 accent-primary-dark"
            />
            I understand these rules.
          </label>

          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
            <button
              type="submit"
              disabled={busy}
              className={`${button} w-full sm:w-auto`}
            >
              Send request
            </button>
            <button
              type="button"
              className="h-11 text-sm font-semibold underline"
              onClick={() => setOpen(false)}
            >
              Keep my place
            </button>
          </div>
        </form>
      )}
    </article>
  );
}

export default function Withdrawals() {
  const { pathname } = useLocation();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const groupsPath = pathname.startsWith("/group-leader")
    ? "/group-leader/dashboard"
    : "/member/groups";

  const load = useCallback(async () => {
    setError("");
    try {
      setData((await resolutionService.getMyOverview()).data);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to load your withdrawals."
      );
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return (
      <p className="rounded-2xl bg-red-50 p-4 text-sm text-red-700">
        {error}{" "}
        <button type="button" onClick={load} className="font-semibold underline">
          Try again
        </button>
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
    <div className="min-w-0 space-y-5 sm:space-y-6 lg:space-y-8">
      <style>{STYLES}</style>

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold text-text sm:text-3xl">
            My Withdrawals
          </h1>
          <p className="mt-0.5 text-xs text-text-muted sm:mt-1 sm:text-sm">
            Leave a group and follow your request.
          </p>
        </div>

        <button
          type="button"
          onClick={load}
          aria-label="Refresh"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary-dark text-sm font-semibold text-white transition hover:opacity-90 sm:h-auto sm:w-auto sm:px-5 sm:py-3"
        >
          <RefreshCw size={17} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(([label, value, description, icon], index) => (
          <StatCard
            key={label}
            index={index}
            label={label}
            value={value}
            description={description}
            icon={icon}
          />
        ))}
      </div>

      <BankCard />

      <section className={panel}>
        <h2 className={sectionTitle}>Groups you can leave</h2>
        {data.eligible.length === 0 && (
          <p className={empty}>
            None of your memberships can request withdrawal now.
          </p>
        )}
        <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2">
          {data.eligible.map((entry) => (
            <RequestForm
              key={entry.membership_id}
              item={entry}
              onDone={load}
            />
          ))}
        </div>
      </section>

      <section className={panel}>
        <h2 className={sectionTitle}>Your requests</h2>
        {data.requests.length === 0 && (
          <p className={empty}>
            You have not requested a withdrawal.{" "}
            <Link to={groupsPath} className="font-semibold underline">
              View your groups
            </Link>
          </p>
        )}
        <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2">
          {data.requests.map((entry) => {
            const [label, style] = STATUS[entry.status] || [
              entry.status,
              "bg-gray-100 text-gray-600",
            ];
            const expired =
              entry.status === "awaiting_replacement" &&
              new Date(entry.replacement_deadline) < new Date();
            return (
              <article key={entry.id} className={item}>
                <Heading item={entry} />

                <span
                  className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${style}`}
                >
                  {label}
                </span>

                <p className="break-words text-sm text-text">
                  Request #{entry.id}, {day(entry.requested_at)}: {entry.reason}
                </p>
                {entry.decision_note && (
                  <p className="break-words text-sm text-text-muted">
                    Admin: {entry.decision_note}
                  </p>
                )}
                {entry.replacement_deadline && (
                  <p className="text-sm text-text-muted">
                    Replacement deadline: {day(entry.replacement_deadline)}
                  </p>
                )}
                {expired && (
                  <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
                    The replacement period has ended. Your group leader or an
                    admin will decide the next step.
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <Tile label="Confirmed paid" value={money(entry.amount_paid)} />
                  <Tile label="Penalty" value={money(entry.penalty)} />
                </div>

                {entry.refunds.length === 0 ? (
                  <p className="text-sm text-text-muted">
                    No refund has been recorded yet.
                  </p>
                ) : (
                  entry.refunds.map((refund) => (
                    <p
                      key={refund.id}
                      className="break-words text-sm font-bold text-text"
                    >
                      Refund {money(refund.amount)}:{" "}
                      {refund.status === "confirmed" ? "paid" : "processing"}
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