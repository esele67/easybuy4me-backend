import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Landmark, Loader2, RefreshCw, Undo2 } from "lucide-react";

import memberService from "../../services/memberService";
import resolutionService from "../../services/resolutionService";
import settlementService from "../../services/settlementService";
import { useToast } from "../../context/ToastContext";
import Modal from "../../components/ui/Modal";
import ProductThumb from "../../components/ui/ProductThumb";
import Skeleton from "../../components/ui/Skeleton";
import {
  Card,
  EmptyState,
  ErrorBanner,
  IconTile,
  PageHeading,
  Pill,
  SectionHeader,
} from "../../components/member/ui";
import {
  Field,
  primaryButtonClass,
  textareaClass,
} from "../../components/member/controls";
import { formatDate, money } from "../../utils/memberFormat";

const STATUS = {
  requested: ["Waiting for review", "blue"],
  awaiting_replacement: ["Awaiting replacement", "amber"],
  completed: ["Completed", "green"],
  rejected: ["Rejected", "red"],
  cancelled: ["Cancelled", "gray"],
};

function Overview({ summary }) {
  const items = [
    ["Requests", summary.total],
    ["In review", summary.awaiting_review],
    ["Completed", summary.completed],
    ["Rejected", summary.rejected],
  ];

  return (
    <Card className="p-4">
      <dl className="grid grid-cols-4 divide-x divide-line text-center">
        {items.map(([label, value]) => (
          <div key={label} className="px-1">
            <dd className="text-2xl font-extrabold text-text">{value ?? 0}</dd>
            <dt className="mt-0.5 text-[11px] font-semibold text-text-muted">
              {label}
            </dt>
          </div>
        ))}
      </dl>
    </Card>
  );
}

// Bank details are edited in one place only: Account > Bank details.
function RefundAccount() {
  const [bank, setBank] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;

    settlementService
      .getBank()
      .then((response) => {
        if (active) setBank(response?.data || {});
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const number = String(bank?.account_number || "");
  const hasDetails = Boolean(number);

  return (
    <Card className="flex items-center gap-3 p-4">
      <IconTile icon={Landmark} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-extrabold text-text">Refund account</p>
        <p className="break-words text-xs text-text-muted">
          {failed
            ? "We couldn't load your account details."
            : !bank
              ? "Loading..."
              : hasDetails
                ? `${bank.bank_name} · ${bank.account_name} · ending ${number.slice(-4)}`
                : "No refund account yet. Add one so a refund can be paid without delay."}
        </p>
      </div>
      <Link
        to="/account/bank"
        className="inline-flex h-10 shrink-0 items-center rounded-xl bg-primary-dark px-4 text-xs font-bold text-white"
      >
        {hasDetails ? "Manage" : "Add"}
      </Link>
    </Card>
  );
}

function RequestSheet({ entry, onClose, onDone }) {
  const { showToast } = useToast();
  const [reason, setReason] = useState("");
  const [accepted, setAccepted] = useState(false);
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
      onClose();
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
    <Modal
      isOpen
      onClose={() => !busy && onClose()}
      title="Request withdrawal"
      description={`${entry.product_name} · ${entry.group_name}`}
      size="md"
    >
      <form onSubmit={submit} className="space-y-5">
        <ul className="list-disc space-y-1.5 rounded-xl bg-blush py-3 pl-8 pr-3 text-sm text-primary-dark">
          <li>You stay in the group until an admin approves your request.</li>
          <li>
            A replacement may take your place within {entry.replacement_days}{" "}
            day(s) of approval.
          </li>
          <li>Refunds use confirmed payments only and are not automatic.</li>
          <li>
            {penalised
              ? "The whole group has paid in full, so the admin will deduct a withdrawal penalty from your refund."
              : "No withdrawal penalty applies to this request."}
          </li>
        </ul>

        <Field label="Why are you leaving?" htmlFor="withdraw-reason">
          <textarea
            id="withdraw-reason"
            required
            minLength={5}
            maxLength={500}
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Tell us why"
            className={textareaClass}
          />
        </Field>

        <label className="flex cursor-pointer items-start gap-3 text-sm text-text">
          <input
            type="checkbox"
            required
            checked={accepted}
            onChange={(event) => setAccepted(event.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-primary-dark"
          />
          I understand these rules.
        </label>

        <button
          type="submit"
          disabled={busy}
          className={`w-full ${primaryButtonClass}`}
        >
          {busy && <Loader2 size={17} className="animate-spin" />}
          {busy ? "Sending..." : "Send request"}
        </button>
      </form>
    </Modal>
  );
}

function Heading({ entry }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <ProductThumb
        product={{ name: entry.product_name, image: entry.image }}
        size="h-12 w-12"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-extrabold text-text">
          {entry.product_name}
        </p>
        <p className="truncate text-xs text-text-muted">
          {entry.group_name} · {entry.quantity} unit(s)
        </p>
      </div>
    </div>
  );
}

function EligibleCard({ entry, onRequest }) {
  return (
    <Card className="space-y-4 p-4">
      <Heading entry={entry} />

      <dl className="grid grid-cols-2 gap-3 rounded-xl bg-cream p-3 text-xs">
        <div>
          <dt className="text-text-muted">Amount due</dt>
          <dd className="break-words text-sm font-extrabold text-text">
            {money(entry.amount_due)}
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">Confirmed paid</dt>
          <dd className="break-words text-sm font-extrabold text-text">
            {money(entry.amount_paid)}
          </dd>
        </div>
      </dl>

      {entry.cutoff_date && (
        <p className="text-xs text-text-muted">
          Withdrawal cutoff {formatDate(entry.cutoff_date, "Not set")}
        </p>
      )}

      <button
        type="button"
        onClick={() => onRequest(entry)}
        className={`w-full ${primaryButtonClass}`}
      >
        Request withdrawal
      </button>
    </Card>
  );
}

function RequestCard({ entry }) {
  const [label, tone] = STATUS[entry.status] || [entry.status, "gray"];

  const expired =
    entry.status === "awaiting_replacement" &&
    new Date(entry.replacement_deadline) < new Date();

  return (
    <Card className="space-y-4 p-4">
      <Heading entry={entry} />

      {/* Withdrawal request */}
      <section className="space-y-2 rounded-xl border border-line p-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-text-muted">
            Withdrawal request
          </h3>
          <Pill tone={tone}>{label}</Pill>
        </div>

        <p className="break-words text-sm text-text">
          Request #{entry.id}, {formatDate(entry.requested_at, "Not set")}:{" "}
          {entry.reason}
        </p>

        {entry.decision_note && (
          <p className="break-words text-sm text-text-muted">
            Admin: {entry.decision_note}
          </p>
        )}

        {entry.replacement_deadline && (
          <p className="text-sm text-text-muted">
            Replacement deadline:{" "}
            {formatDate(entry.replacement_deadline, "Not set")}
          </p>
        )}

        {expired && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
            The replacement period has ended. Your group leader or an admin
            will decide the next step.
          </p>
        )}
      </section>

      {/* Refund: tracked on its own */}
      <section className="space-y-3 rounded-xl border border-line p-3">
        <h3 className="text-xs font-extrabold uppercase tracking-wide text-text-muted">
          Refund
        </h3>

        <dl className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <dt className="text-text-muted">Confirmed paid</dt>
            <dd className="break-words text-sm font-extrabold text-text">
              {money(entry.amount_paid)}
            </dd>
          </div>
          <div>
            <dt className="text-text-muted">Penalty</dt>
            <dd className="break-words text-sm font-extrabold text-text">
              {money(entry.penalty)}
            </dd>
          </div>
        </dl>

        {entry.refunds.length === 0 ? (
          <p className="text-sm text-text-muted">
            No refund has been recorded yet.
          </p>
        ) : (
          entry.refunds.map((refund) => (
            <div
              key={refund.id}
              className="flex items-center justify-between gap-3 rounded-lg bg-cream p-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-text">
                  {money(refund.amount)}
                </p>
                {refund.reference && (
                  <p className="break-all text-xs text-text-muted">
                    Ref. {refund.reference}
                  </p>
                )}
              </div>
              <Pill tone={refund.status === "confirmed" ? "green" : "amber"}>
                {refund.status === "confirmed" ? "Paid" : "Processing"}
              </Pill>
            </div>
          ))
        )}
      </section>
    </Card>
  );
}

export default function MyWithdrawals() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [target, setTarget] = useState(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    setError("");

    try {
      setData((await resolutionService.getMyOverview()).data);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to load your withdrawals."
      );
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!data && error) {
    return (
      <div className="mx-auto max-w-2xl">
        <ErrorBanner message={error} onRetry={() => load()} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl">
      <PageHeading
        title="Withdrawals and refunds"
        subtitle="Leave a group and follow your request and refund."
        action={
          <button
            type="button"
            onClick={() => load({ silent: true })}
            className={primaryButtonClass}
          >
            <RefreshCw size={17} className={refreshing ? "animate-spin" : ""} />
            Refresh
          </button>
        }
      />

      <div className="space-y-6">
        <ErrorBanner message={error} onRetry={() => load()} />

        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <Overview summary={data.summary} />
          </div>
          <button
            type="button"
            onClick={() => load({ silent: true })}
            aria-label="Refresh"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-text-muted shadow-sm transition active:scale-95 lg:hidden"
          >
            <RefreshCw size={17} className={refreshing ? "animate-spin" : ""} />
          </button>
        </div>

        <RefundAccount />

        <section>
          <SectionHeader
            title="Groups you can leave"
            subtitle="Your active memberships"
          />
          {data.eligible.length === 0 ? (
            <EmptyState
              icon={Undo2}
              title="Nothing to withdraw from"
              message="None of your memberships can request withdrawal now."
              action={{ label: "View my purchases", to: "/member/groups" }}
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {data.eligible.map((entry) => (
                <EligibleCard
                  key={entry.membership_id}
                  entry={entry}
                  onRequest={setTarget}
                />
              ))}
            </div>
          )}
        </section>

        <section>
          <SectionHeader
            title="Your requests"
            subtitle="Request status and refunds are shown separately"
          />
          {data.requests.length === 0 ? (
            <EmptyState
              icon={Undo2}
              title="No withdrawal requests"
              message="You have not requested a withdrawal."
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {data.requests.map((entry) => (
                <RequestCard key={entry.id} entry={entry} />
              ))}
            </div>
          )}
        </section>
      </div>

      {target && (
        <RequestSheet
          key={target.membership_id}
          entry={target}
          onClose={() => setTarget(null)}
          onDone={() => load({ silent: true })}
        />
      )}
    </div>
  );
}