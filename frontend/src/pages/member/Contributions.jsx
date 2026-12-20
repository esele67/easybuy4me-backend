import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Receipt,
  RefreshCw,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";

import memberService from "../../services/memberService";
import { useToast } from "../../context/ToastContext";
import { buildStanding } from "../../hooks/useMyGroupStanding";
import Modal from "../../components/ui/Modal";
import ProductThumb from "../../components/ui/ProductThumb";
import Skeleton from "../../components/ui/Skeleton";
import { PaymentBadge } from "../../components/groups/PaymentStatus";
import {
  Card,
  EmptyState,
  ErrorBanner,
  PageHeading,
  ProgressBar,
  SectionHeader,
  StatusPill,
} from "../../components/member/ui";
import {
  Chip,
  ChipRow,
  Field,
  inputClass,
  primaryButtonClass,
} from "../../components/member/controls";
import PaymentSuccessModal from "../../components/member/PaymentSuccessModal";
import { ReceiptModal } from "../../components/member/PaymentReceipt";
import { formatDateTime } from "../../utils/receiptImage";
import { formatDate, money } from "../../utils/memberFormat";

const PAGE_STEP = 8;
const POLL_INTERVAL_MS = 3000;
const POLL_MAX_ATTEMPTS = 40; // about two minutes

const HISTORY_TABS = [
  ["all", "All"],
  ["pending", "Pending"],
  ["confirmed", "Confirmed"],
  ["failed", "Unsuccessful"],
  ["rejected", "Rejected"],
];

const matchesTab = (item, tab) => {
  if (tab === "all") return true;
  if (tab === "failed") return ["failed", "abandoned"].includes(item.status);
  return item.status === tab;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const getEmptyForm = () => ({ membership_id: "", amount: "" });

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.message || error?.message || fallback;

const getProduct = (membership) => {
  const group = membership?.group;

  return {
    name: group?.product?.name || group?.name || "Purchasing group",
    image: group?.product?.image_url || "",
  };
};

const percent = (value, total) =>
  total > 0 ? Math.min(100, (value / total) * 100) : 0;

const isPaystack = (item) => item.method === "paystack";

const isWaitingPaystack = (item) =>
  item.type === "payment" && isPaystack(item) && item.status === "pending";

const isExpired = (item) =>
  item.expires_at && new Date(item.expires_at) <= new Date();

const statusLabel = (item) => {
  if (isPaystack(item) && item.status === "pending") return "Awaiting payment";
  if (item.status === "failed") return "Failed";
  if (item.status === "abandoned") return "Abandoned";
  return undefined;
};

const methodText = (item) => {
  if (isPaystack(item)) {
    return item.paystack_channel
      ? `Paystack · ${item.paystack_channel}`
      : "Paystack";
  }
  return String(item.method || "—").replaceAll("_", " ");
};

const failureNote = (item) => {
  if (String(item.rejection_reason || "").startsWith("Paystack received")) {
    return `Paystack received this payment but it could not be applied to your membership. Please contact support and quote reference ${item.paystack_reference}.`;
  }

  if (item.status === "abandoned") {
    return "This payment was not completed, so nothing was added to your contributions.";
  }

  return (
    item.gateway_response ||
    "Paystack reported that this payment did not go through."
  );
};

const NOTICES = {
  checking: {
    tone: "bg-blush text-primary-dark",
    title: "Confirming your payment with Paystack...",
    body: "Please keep this page open. This usually takes a few seconds.",
    busy: true,
  },
  timeout: {
    tone: "bg-amber-50 text-amber-800",
    title: "Still waiting for Paystack",
    body: "Paystack has not confirmed this payment yet. If you completed it, it will be confirmed automatically and you will be notified. Nothing is added to your confirmed balance until then.",
    retry: true,
  },
  failed: {
    tone: "bg-red-50 text-red-700",
    title: "Payment was not successful",
    body: "Paystack reported that this payment did not go through, so it was not added to your contributions. You can try again.",
  },
  abandoned: {
    tone: "bg-gray-100 text-gray-700",
    title: "Payment was not completed",
    body: "This payment was not completed, so nothing was added to your contributions. You can start a new payment.",
  },
  missing: {
    tone: "bg-red-50 text-red-700",
    title: "Payment not found",
    body: "We could not find this payment on your account.",
  },
  receipt_delay: {
    tone: "bg-green-50 text-green-800",
    title: "Payment confirmed",
    body: "Paystack confirmed your payment. Your receipt is still being prepared. Open it from your transaction history in a moment.",
  },
};

function PaymentNotice({ tracker, onCheckAgain, onDismiss }) {
  const notice = NOTICES[tracker.phase];
  if (!notice) return null;

  const unapplied = String(
    tracker.contribution?.rejection_reason || ""
  ).startsWith("Paystack received");

  const body =
    tracker.phase === "failed" && unapplied
      ? failureNote(tracker.contribution)
      : notice.body;

  return (
    <div role="status" className={`rounded-2xl p-4 ${notice.tone}`}>
      <div className="flex items-start gap-3">
        {notice.busy && (
          <Loader2 size={18} className="mt-0.5 shrink-0 animate-spin" />
        )}

        <div className="min-w-0 flex-1">
          <p className="text-sm font-extrabold">{notice.title}</p>
          <p className="mt-1 text-xs leading-relaxed">{body}</p>

          {!notice.busy && (
            <div className="mt-3 flex flex-wrap gap-2">
              {notice.retry && (
                <button
                  type="button"
                  onClick={onCheckAgain}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-bold"
                >
                  <RefreshCw size={14} />
                  Check again
                </button>
              )}
              <button
                type="button"
                onClick={onDismiss}
                className="h-9 rounded-lg px-3 text-xs font-bold underline"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function MemberContributions() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedMembershipId = searchParams.get("membership_id");
  const returnReference =
    searchParams.get("reference") || searchParams.get("trxref");

  const preselected = useRef(false);
  const handledReturn = useRef(false);
  const checkedOnLoad = useRef(false);
  const tracking = useRef(new Set());
  const celebrated = useRef(new Set());
  const mounted = useRef(true);

  const [memberships, setMemberships] = useState([]);
  const [contributions, setContributions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState(getEmptyForm);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [historyFilter, setHistoryFilter] = useState("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP);

  const [tracker, setTracker] = useState(null);
  const [success, setSuccess] = useState(null);
  const [receiptFor, setReceiptFor] = useState(null);
  const [confirmCancelId, setConfirmCancelId] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const loadData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError("");

    try {
      const [membershipResponse, contributionResponse] = await Promise.all([
        memberService.getMyMemberships(),
        memberService.getMyContributions({ page: 1, limit: 100 }),
      ]);

      let contributionList = contributionResponse?.data?.contributions || [];
      const pagination = contributionResponse?.data?.pagination;

      // Fetch the remaining history pages when necessary.
      if (pagination?.totalPages > 1) {
        for (let page = 2; page <= pagination.totalPages; page += 1) {
          const response = await memberService.getMyContributions({
            page,
            limit: 100,
          });

          contributionList = [
            ...contributionList,
            ...(response?.data?.contributions || []),
          ];
        }
      }

      const membershipList = membershipResponse?.data?.memberships || [];

      setMemberships(membershipList);
      setContributions(contributionList);

      return { memberships: membershipList, contributions: contributionList };
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Unable to load your contributions. Please try again."
        )
      );
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  /* ---------------------------- Verification ---------------------------- */

  // Runs only when the BACKEND reports the payment confirmed with a receipt.
  const handleConfirmed = useCallback(
    async (result) => {
      const contribution = result.contribution;

      if (celebrated.current.has(contribution.id)) return;
      celebrated.current.add(contribution.id);

      const fresh = await loadData({ silent: true });
      const membership = fresh?.memberships.find(
        (item) => Number(item.id) === Number(contribution.group_member_id)
      );

      let coversEverything = false;

      if (membership && fresh) {
        const confirmedTotal = fresh.contributions
          .filter(
            (item) =>
              Number(item.group_member_id) === Number(membership.id) &&
              item.type === "payment" &&
              item.status === "confirmed"
          )
          .reduce((sum, item) => sum + Number(item.amount || 0), 0);

        coversEverything =
          confirmedTotal >= Number(membership.amount_due || 0) - 0.005;
      }

      setTracker(null);
      setSuccess({ contribution, coversEverything });
    },
    [loadData]
  );

  // Asks the backend (which asks Paystack) until the payment is settled.
  const trackPayment = useCallback(
    async (reference, { maxAttempts = POLL_MAX_ATTEMPTS } = {}) => {
      if (!reference || tracking.current.has(reference)) return;

      tracking.current.add(reference);
      setTracker({ reference, phase: "checking" });

      let receiptWaits = 0;

      try {
        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
          if (!mounted.current) return;

          let result = null;

          try {
            const response = await memberService.getPaystackStatus(reference);
            result = response?.data || null;
          } catch (err) {
            if (err?.response?.status === 404) {
              setTracker({ reference, phase: "missing" });
              return;
            }
            // A network hiccup: keep trying.
          }

          if (result?.status === "confirmed") {
            if (result.receipt_ready) {
              await handleConfirmed(result);
              return;
            }

            receiptWaits += 1;

            if (receiptWaits >= 3) {
              await loadData({ silent: true });
              setTracker({ reference, phase: "receipt_delay" });
              return;
            }
          } else if (
            result?.status === "failed" ||
            result?.status === "abandoned"
          ) {
            await loadData({ silent: true });
            setTracker({
              reference,
              phase: result.status,
              contribution: result.contribution,
            });
            return;
          }

          if (attempt < maxAttempts - 1) await sleep(POLL_INTERVAL_MS);
        }

        setTracker({ reference, phase: "timeout" });
        loadData({ silent: true });
      } finally {
        tracking.current.delete(reference);
      }
    },
    [handleConfirmed, loadData]
  );

  // One quiet check for a payment started earlier (no banner, no polling).
  const quietCheck = useCallback(
    async (reference) => {
      if (tracking.current.has(reference)) return;

      try {
        const response = await memberService.getPaystackStatus(reference);
        const result = response?.data;

        if (result?.status === "confirmed" && result.receipt_ready) {
          await handleConfirmed(result);
        } else if (result && result.status !== "pending") {
          await loadData({ silent: true });
        }
      } catch {
        // Ignored: the payment is shown as pending until the next check.
      }
    },
    [handleConfirmed, loadData]
  );

  // Returning from Paystack checkout: ?reference=...
  useEffect(() => {
    if (!returnReference || handledReturn.current) return;

    handledReturn.current = true;

    const next = new URLSearchParams(searchParams);
    next.delete("reference");
    next.delete("trxref");
    setSearchParams(next, { replace: true });

    trackPayment(returnReference);
  }, [returnReference, searchParams, setSearchParams, trackPayment]);

  // Opening the page with an unfinished Paystack payment: check it once.
  useEffect(() => {
    if (loading || checkedOnLoad.current) return;

    checkedOnLoad.current = true;

    contributions
      .filter(isWaitingPaystack)
      .forEach((item) => quietCheck(item.paystack_reference));
  }, [loading, contributions, quietCheck]);

  /* ------------------------------ Derived data ------------------------------ */

  const membershipById = useMemo(
    () => new Map(memberships.map((item) => [String(item.id), item])),
    [memberships]
  );

  const sumPayments = useCallback(
    (membershipId, statuses) =>
      contributions
        .filter(
          (item) =>
            Number(item.group_member_id) === Number(membershipId) &&
            item.type === "payment" &&
            statuses.includes(item.status)
        )
        .reduce((sum, item) => sum + Number(item.amount || 0), 0),
    [contributions]
  );

  const activeMemberships = useMemo(
    () => memberships.filter((membership) => membership.status === "active"),
    [memberships]
  );

  const owedRows = useMemo(
    () =>
      activeMemberships.map((membership) => {
        const due = Number(membership.amount_due || 0);
        const confirmed = sumPayments(membership.id, ["confirmed"]);
        const pending = sumPayments(membership.id, ["pending"]);
        const available = Math.max(0, due - confirmed - pending);
        const acceptsPayments = membership.group?.status === "open";

        return {
          membership,
          due,
          confirmed,
          pending,
          available,
          payable: acceptsPayments && available > 0,
          standing: buildStanding({ due, confirmed, pending }),
        };
      }),
    [activeMemberships, sumPayments]
  );

  const payableRows = owedRows.filter((row) => row.payable);

  const summary = useMemo(() => {
    const sumByStatus = (status) =>
      contributions
        .filter((item) => item.type === "payment" && item.status === status)
        .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    const outstanding = owedRows.reduce(
      (sum, row) => sum + Math.max(0, row.due - row.confirmed),
      0
    );

    return {
      totalPaid: sumByStatus("confirmed"),
      totalPending: sumByStatus("pending"),
      outstanding,
    };
  }, [contributions, owedRows]);

  const waitingPayments = contributions.filter(isWaitingPaystack);

  const selectedRow = payableRows.find(
    (row) => String(row.membership.id) === String(form.membership_id)
  );
  const selectedMembership = selectedRow?.membership;
  const availableBalance = selectedRow?.available || 0;

  /* -------------------------------- Actions -------------------------------- */

  const openPay = useCallback(
    (membershipId = "") => {
      const id =
        membershipId ||
        (payableRows.length === 1 ? String(payableRows[0].membership.id) : "");

      setForm({ ...getEmptyForm(), membership_id: String(id) });
      setSheetOpen(true);
    },
    [payableRows]
  );

  // Arriving from "Pay balance": open the payment sheet once, ready to go.
  useEffect(() => {
    if (preselected.current || !requestedMembershipId || loading) return;
    if (memberships.length === 0) return;

    preselected.current = true;

    const match = payableRows.find(
      (row) => String(row.membership.id) === String(requestedMembershipId)
    );

    if (match) {
      setForm({
        ...getEmptyForm(),
        membership_id: String(match.membership.id),
      });
      setSheetOpen(true);
    }
  }, [loading, memberships, payableRows, requestedMembershipId]);

  const updateForm = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const closeSheet = () => {
    if (!starting) setSheetOpen(false);
  };

  // Starting a payment only creates a PENDING record and opens Paystack.
  const handlePay = async (event) => {
    event.preventDefault();

    if (!selectedMembership) {
      showToast("Please select a valid group membership.", "error");
      return;
    }

    const amount = Number(form.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      showToast("Please enter a valid payment amount.", "error");
      return;
    }

    if (amount > availableBalance) {
      showToast(
        `The most you can pay right now is ${money(
          availableBalance
        )}. This already counts payments that are still pending.`,
        "error"
      );
      return;
    }

    setStarting(true);

    try {
      const response = await memberService.initiatePaystackPayment(
        selectedMembership.id,
        {
          amount: form.amount,
          idempotency_key: crypto.randomUUID(),
        }
      );

      const url = response?.data?.authorization_url;

      if (!url) {
        throw new Error("Paystack did not return a checkout link.");
      }

      window.location.assign(url);
    } catch (err) {
      showToast(
        getErrorMessage(err, "Unable to start your payment. Please try again."),
        "error"
      );
      setStarting(false);
    }
  };

  const checkNow = (item) =>
    trackPayment(item.paystack_reference, { maxAttempts: 2 });

  const cancelPayment = async (item) => {
    if (confirmCancelId !== item.id) {
      setConfirmCancelId(item.id);
      return;
    }

    setBusyId(item.id);
    setConfirmCancelId(null);

    try {
      const response = await memberService.cancelPaystackPayment(item.id);
      const result = response?.data;

      if (result?.status === "confirmed" && result.receipt_ready) {
        await handleConfirmed(result);
      } else {
        showToast("Payment cancelled.", "success");
        await loadData({ silent: true });
      }
    } catch (err) {
      showToast(
        getErrorMessage(err, "Unable to cancel this payment."),
        "error"
      );
    } finally {
      setBusyId(null);
    }
  };

  const filteredHistory = contributions.filter((item) =>
    matchesTab(item, historyFilter)
  );
  const visibleHistory = filteredHistory.slice(0, visibleCount);

  const countFor = (value) =>
    contributions.filter((item) => matchesTab(item, value)).length;

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-52 w-full rounded-3xl" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeading
        title="Payments"
        subtitle="Track what you owe and pay securely with Paystack."
      />

      <div className="space-y-6">
        <ErrorBanner message={error} onRetry={() => loadData()} />

        {tracker && (
          <PaymentNotice
            tracker={tracker}
            onCheckAgain={() => trackPayment(tracker.reference)}
            onDismiss={() => setTracker(null)}
          />
        )}

        <section className="rounded-3xl bg-primary-dark p-5 text-white shadow-lg shadow-primary-dark/20 sm:p-6">
          <p className="text-xs font-semibold text-white/70">
            Outstanding balance
          </p>
          <p className="mt-1 break-words text-4xl font-extrabold leading-none">
            {money(summary.outstanding)}
          </p>
          <p className="mt-2 text-sm text-white/75">
            Remaining after confirmed payments
          </p>

          <dl className="mt-5 grid grid-cols-2 gap-3 rounded-2xl bg-white/10 p-3">
            <div className="min-w-0">
              <dt className="text-xs text-white/70">Confirmed</dt>
              <dd className="break-words text-base font-extrabold">
                {money(summary.totalPaid)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-white/70">Awaiting confirmation</dt>
              <dd className="break-words text-base font-extrabold">
                {money(summary.totalPending)}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            disabled={payableRows.length === 0}
            onClick={() => openPay()}
            className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-white text-sm font-bold text-primary-dark transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Wallet size={17} />
            {payableRows.length === 0
              ? "Nothing to pay right now"
              : "Pay with Paystack"}
          </button>
        </section>

        {waitingPayments.length > 0 && (
          <section>
            <SectionHeader
              title="Awaiting payment"
              subtitle="Finish these on Paystack, or cancel them to free up your balance"
            />

            <div className="space-y-3">
              {waitingPayments.map((item) => {
                const group = item.groupMember?.group;
                const expired = isExpired(item);
                const busy = busyId === item.id;

                return (
                  <Card key={item.id} className="border border-amber-200 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-text">
                          {group?.product?.name || group?.name || "Group payment"}
                        </p>
                        <p className="mt-0.5 text-xs text-text-muted">
                          Started {formatDateTime(item.createdAt)}
                        </p>
                      </div>
                      <p className="shrink-0 text-base font-extrabold text-text">
                        {money(item.amount)}
                      </p>
                    </div>

                    <p className="mt-2 text-xs text-amber-800">
                      {expired
                        ? "This checkout has expired. Check its status or cancel it."
                        : "Not confirmed yet. It only counts once Paystack confirms the money was received."}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {!expired && item.paystack_authorization_url && (
                        <button
                          type="button"
                          onClick={() =>
                            window.location.assign(item.paystack_authorization_url)
                          }
                          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary-dark px-4 text-xs font-bold text-white"
                        >
                          <ExternalLink size={14} />
                          Continue payment
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => checkNow(item)}
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-4 text-xs font-bold text-text disabled:opacity-60"
                      >
                        <RefreshCw size={14} />
                        Check status
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => cancelPayment(item)}
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-red-700 disabled:opacity-60"
                      >
                        {busy ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <XCircle size={14} />
                        )}
                        {confirmCancelId === item.id ? "Tap again to cancel" : "Cancel"}
                      </button>
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>
        )}

        <section>
          <SectionHeader
            title="What you owe"
            subtitle="Your active purchases"
          />

          {owedRows.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No groups accepting payments"
              message="You currently have no active group memberships."
              action={{ label: "Browse products", to: "/member/browse" }}
            />
          ) : (
            <div className="space-y-3">
              {owedRows.map((row) => {
                const product = getProduct(row.membership);

                return (
                  <Card key={row.membership.id} className="p-4">
                    <div className="flex items-center gap-3">
                      <ProductThumb product={product} size="h-12 w-12" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-extrabold text-text">
                          {product.name}
                        </p>
                        <p className="truncate text-xs text-text-muted">
                          {row.membership.group?.name} ·{" "}
                          {row.membership.quantity || 0} unit(s)
                        </p>
                      </div>
                      <PaymentBadge state={row.standing.state} />
                    </div>

                    <div className="mt-3">
                      <ProgressBar
                        confirmed={percent(row.confirmed, row.due)}
                        pending={percent(row.pending, row.due)}
                      />
                      <div className="mt-2 flex items-center justify-between gap-3 text-xs font-semibold text-text-muted">
                        <span>
                          {money(row.confirmed + row.pending)} of {money(row.due)}
                        </span>
                        <span>
                          {row.available > 0
                            ? `${money(row.available)} left to pay`
                            : "Fully covered"}
                        </span>
                      </div>
                    </div>

                    {row.payable && (
                      <button
                        type="button"
                        onClick={() => openPay(String(row.membership.id))}
                        className={`mt-3 w-full ${primaryButtonClass}`}
                      >
                        <Wallet size={16} />
                        Pay now
                      </button>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        <section>
          <SectionHeader
            title="Transaction history"
            subtitle="Every payment and refund on your account"
          />

          <ChipRow label="Filter transactions" className="mb-3">
            {HISTORY_TABS.map(([value, label]) => (
              <Chip
                key={value}
                active={historyFilter === value}
                count={countFor(value)}
                onClick={() => {
                  setHistoryFilter(value);
                  setVisibleCount(PAGE_STEP);
                }}
              >
                {label}
              </Chip>
            ))}
          </ChipRow>

          {filteredHistory.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No contributions found"
              message={
                contributions.length === 0
                  ? "Your payment history will appear here after you make your first payment."
                  : "There are no payments with this status."
              }
            />
          ) : (
            <div className="space-y-3">
              {visibleHistory.map((item) => {
                const membership = membershipById.get(
                  String(item.group_member_id)
                );
                const group = item.groupMember?.group;
                const product = {
                  name:
                    group?.product?.name ||
                    getProduct(membership).name ||
                    group?.name ||
                    "Group contribution",
                  image:
                    group?.product?.image_url || getProduct(membership).image,
                };
                const isRefund = item.type === "refund";
                const reference = item.paystack_reference || item.reference;
                const leaving = ["withdrawing", "withdrawn"].includes(
                  membership?.status || item.groupMember?.status
                );

                return (
                  <Card key={item.id} className="p-4">
                    <div className="flex items-center gap-3">
                      <ProductThumb product={product} size="h-11 w-11" />

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-text">
                          {product.name}
                        </p>
                        <p className="truncate text-xs text-text-muted">
                          {isRefund ? "Refund" : "Payment"} ·{" "}
                          {formatDate(
                            item.paid_at || item.payment_date || item.createdAt
                          )}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <p
                          className={`text-sm font-extrabold ${
                            isRefund ? "text-green-700" : "text-text"
                          }`}
                        >
                          {isRefund ? "+" : ""}
                          {money(item.amount)}
                        </p>
                        <StatusPill
                          status={item.status}
                          label={statusLabel(item)}
                        />
                      </div>
                    </div>

                    <p className="mt-3 break-all border-t border-line pt-3 text-xs capitalize text-text-muted">
                      {methodText(item)}
                      {reference ? ` · Ref ${reference}` : ""}
                    </p>

                    {item.type === "payment" &&
                      isPaystack(item) &&
                      item.status === "confirmed" && (
                        <button
                          type="button"
                          onClick={() => setReceiptFor(item.id)}
                          className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-xl bg-blush px-4 text-xs font-bold text-primary-dark"
                        >
                          <Receipt size={15} />
                          View receipt
                        </button>
                      )}

                    {item.type === "payment" && item.status === "pending" && leaving && (
                      <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
                        {isPaystack(item)
                          ? "You are leaving this group. Once Paystack confirms this payment, it is added to your refund."
                          : "You are leaving this group. This payment is still waiting for admin verification. Once it is confirmed, it is added to your refund."}
                      </p>
                    )}

                    {isPaystack(item) &&
                      ["failed", "abandoned"].includes(item.status) && (
                        <p className="mt-3 rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700">
                          {failureNote(item)}
                        </p>
                      )}

                    {!isPaystack(item) &&
                      item.status === "rejected" &&
                      item.rejection_reason && (
                        <p className="mt-3 rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700">
                          Reason for rejection: {item.rejection_reason}
                        </p>
                      )}
                  </Card>
                );
              })}

              <div className="flex flex-col items-center gap-3 pt-1">
                <p className="text-xs text-text-muted">
                  Showing {visibleHistory.length} of {filteredHistory.length}
                </p>
                {visibleCount < filteredHistory.length && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount((count) => count + PAGE_STEP)}
                    className="h-11 w-full rounded-xl border border-line bg-white px-5 text-sm font-semibold text-text transition active:bg-blush sm:w-auto"
                  >
                    Show more
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      <Modal
        isOpen={sheetOpen}
        onClose={closeSheet}
        title="Pay with Paystack"
        description="You will be taken to Paystack's secure checkout."
        size="md"
      >
        <form onSubmit={handlePay} className="space-y-5">
          <Field label="Select group" htmlFor="membership_id">
            <select
              id="membership_id"
              name="membership_id"
              value={form.membership_id}
              onChange={updateForm}
              required
              className={inputClass}
            >
              <option value="">Choose a group</option>
              {payableRows.map((row) => (
                <option key={row.membership.id} value={row.membership.id}>
                  {getProduct(row.membership).name} · {row.membership.group?.name}
                </option>
              ))}
            </select>
          </Field>

          {selectedRow && (
            <div className="rounded-2xl border border-line bg-cream p-4">
              <div className="flex items-center gap-3">
                <ProductThumb
                  product={getProduct(selectedMembership)}
                  size="h-12 w-12"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-text">
                    {getProduct(selectedMembership).name}
                  </p>
                  <p className="truncate text-xs text-text-muted">
                    {selectedMembership.group?.name} ·{" "}
                    {selectedMembership.quantity || 0} unit(s)
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <ProgressBar
                  confirmed={percent(selectedRow.confirmed, selectedRow.due)}
                  pending={percent(selectedRow.pending, selectedRow.due)}
                />
              </div>

              <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <dt className="text-text-muted">Amount due</dt>
                  <dd className="break-words font-extrabold text-text">
                    {money(selectedRow.due)}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-muted">Confirmed</dt>
                  <dd className="break-words font-extrabold text-primary-dark">
                    {money(selectedRow.confirmed)}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-muted">You can pay</dt>
                  <dd className="break-words font-extrabold text-text">
                    {money(availableBalance)}
                  </dd>
                </div>
              </dl>

              {selectedRow.pending > 0 && (
                <p className="mt-3 text-xs text-amber-800">
                  {money(selectedRow.pending)} is still awaiting confirmation
                  and is already deducted from what you can pay.
                </p>
              )}
            </div>
          )}

          <Field label="Amount (₦)" htmlFor="amount">
            <input
              id="amount"
              name="amount"
              type="number"
              inputMode="decimal"
              value={form.amount}
              onChange={updateForm}
              min="0.01"
              max={availableBalance || undefined}
              step="0.01"
              placeholder="Enter amount"
              required
              className={inputClass}
            />
            {selectedRow && availableBalance > 0 && (
              <button
                type="button"
                onClick={() =>
                  setForm((previous) => ({
                    ...previous,
                    amount: String(availableBalance),
                  }))
                }
                className="mt-2 inline-flex h-9 items-center rounded-full bg-blush px-4 text-xs font-bold text-primary-dark"
              >
                Pay full balance ({money(availableBalance)})
              </button>
            )}
          </Field>

          <p className="rounded-xl bg-blush p-3 text-xs leading-relaxed text-primary-dark">
            At checkout, Paystack shows the ways you can pay (card, bank
            transfer or USSD, depending on what is available). Your payment is
            added to your contributions only after Paystack confirms the money
            was received.
          </p>

          <button
            type="submit"
            disabled={starting || !selectedMembership || availableBalance <= 0}
            className={`w-full ${primaryButtonClass}`}
          >
            {starting ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Wallet size={17} />
            )}
            {starting ? "Opening Paystack..." : "Pay with Paystack"}
          </button>
        </form>
      </Modal>

      <PaymentSuccessModal
        data={success}
        onClose={() => setSuccess(null)}
        onViewReceipt={() => {
          const id = success?.contribution?.id;
          setSuccess(null);
          if (id) setReceiptFor(id);
        }}
      />

      {receiptFor && (
        <ReceiptModal
          contributionId={receiptFor}
          onClose={() => setReceiptFor(null)}
        />
      )}
    </div>
  );
}