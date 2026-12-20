import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Loader2, Receipt, Send, Users, Wallet } from "lucide-react";

import memberService from "../../services/memberService";
import { useToast } from "../../context/ToastContext";
import { useCelebration } from "../../context/CelebrationContext";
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
  Segmented,
  inputClass,
  primaryButtonClass,
  textareaClass,
} from "../../components/member/controls";
import { formatDate, money } from "../../utils/memberFormat";

const PAGE_STEP = 8;

const HISTORY_TABS = [
  ["all", "All"],
  ["pending", "Pending"],
  ["confirmed", "Confirmed"],
  ["rejected", "Rejected"],
];

const METHODS = [
  ["bank_transfer", "Bank transfer"],
  ["cash", "Cash"],
  ["pos", "POS"],
  ["other", "Other"],
];

const today = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getEmptyForm = () => ({
  membership_id: "",
  amount: "",
  method: "bank_transfer",
  reference: "",
  payment_date: today(),
  notes: "",
});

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

export default function MemberContributions() {
  const { showToast } = useToast();
  const { celebrate } = useCelebration();
  const [searchParams] = useSearchParams();
  const requestedMembershipId = searchParams.get("membership_id");
  const preselected = useRef(false);

  const [memberships, setMemberships] = useState([]);
  const [contributions, setContributions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState(getEmptyForm);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [historyFilter, setHistoryFilter] = useState("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP);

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

      setMemberships(membershipResponse?.data?.memberships || []);
      setContributions(contributionList);
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Unable to load your contributions. Please try again."
        )
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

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

  // Active memberships. Payments are only accepted while the group is open.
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

  const selectedRow = payableRows.find(
    (row) => String(row.membership.id) === String(form.membership_id)
  );
  const selectedMembership = selectedRow?.membership;
  const availableBalance = selectedRow?.available || 0;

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
    if (!submitting) setSheetOpen(false);
  };

  const handleSubmit = async (event) => {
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
        `Your remaining amount available for submission is ${money(
          availableBalance
        )}. This includes payments awaiting verification.`,
        "error"
      );
      return;
    }

    // Worked out before submitting, while the old history is still loaded.
    const isFirstPayment = !contributions.some((item) => item.type === "payment");
    const coversEverything = availableBalance - amount < 0.005;
    const celebrationData = {
      amount: money(amount),
      groupName: selectedMembership.group?.name,
    };

    setSubmitting(true);

    try {
      await memberService.submitContribution(selectedMembership.id, {
        amount: form.amount,
        method: form.method,
        reference: form.reference.trim() || null,
        payment_date: form.payment_date,
        notes: form.notes.trim() || null,
        idempotency_key: crypto.randomUUID(),
      });

      setSheetOpen(false);

      if (coversEverything) {
        celebrate("fully_paid", celebrationData);
      } else if (isFirstPayment) {
        celebrate("first_payment", celebrationData);
      } else {
        showToast(
          "Your payment has been submitted. It is awaiting admin verification.",
          "success"
        );
      }

      setForm(getEmptyForm());
      await loadData({ silent: true });
    } catch (err) {
      showToast(
        getErrorMessage(err, "Unable to submit your payment. Please try again."),
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const filteredHistory = contributions.filter(
    (item) => historyFilter === "all" || item.status === historyFilter
  );
  const visibleHistory = filteredHistory.slice(0, visibleCount);

  const countFor = (value) =>
    value === "all"
      ? contributions.length
      : contributions.filter((item) => item.status === value).length;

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
        subtitle="Track what you owe and submit your contributions."
      />

      <div className="space-y-6">
        <ErrorBanner message={error} onRetry={() => loadData()} />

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
              <dt className="text-xs text-white/70">Awaiting verification</dt>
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
            {payableRows.length === 0 ? "Nothing to pay right now" : "Make a payment"}
          </button>
        </section>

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
                  ? "Your payment history will appear here after you submit your first payment."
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
                          {formatDate(item.payment_date || item.createdAt)}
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
                        <StatusPill status={item.status} />
                      </div>
                    </div>

                    <p className="mt-3 break-all border-t border-line pt-3 text-xs capitalize text-text-muted">
                      {String(item.method || "—").replaceAll("_", " ")}
                      {item.reference ? ` · Ref ${item.reference}` : ""}
                    </p>

                    {item.type === "payment" &&
                      item.status === "pending" &&
                      ["withdrawing", "withdrawn"].includes(
                        membership?.status || item.groupMember?.status
                      ) && (
                        <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
                          You are leaving this group. This payment is still
                          waiting for admin verification. Once it is confirmed,
                          it is added to your refund.
                        </p>
                      )}

                    {item.status === "rejected" && item.rejection_reason && (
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
        title="Make a payment"
        description="Submit your payment details for admin verification."
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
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
                  <dt className="text-text-muted">Confirmed</dt>
                  <dd className="break-words font-extrabold text-primary-dark">
                    {money(selectedRow.confirmed)}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-muted">Awaiting</dt>
                  <dd className="break-words font-extrabold text-amber-700">
                    {money(selectedRow.pending)}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-muted">You can pay</dt>
                  <dd className="break-words font-extrabold text-text">
                    {money(availableBalance)}
                  </dd>
                </div>
              </dl>

              <p className="mt-3 text-xs text-text-muted">
                Pending and confirmed payments are both deducted when
                calculating the amount you can submit.
              </p>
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

          <Field label="Payment method">
            <Segmented
              label="Payment method"
              options={METHODS}
              value={form.method}
              onChange={(method) =>
                setForm((previous) => ({ ...previous, method }))
              }
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Payment date" htmlFor="payment_date">
              <input
                id="payment_date"
                name="payment_date"
                type="date"
                value={form.payment_date}
                onChange={updateForm}
                max={today()}
                required
                className={inputClass}
              />
            </Field>

            <Field label="Payment reference" htmlFor="reference" hint="optional">
              <input
                id="reference"
                name="reference"
                value={form.reference}
                onChange={updateForm}
                maxLength={80}
                placeholder="Transaction reference"
                className={inputClass}
              />
            </Field>
          </div>

          <Field label="Notes" htmlFor="notes" hint="optional">
            <textarea
              id="notes"
              name="notes"
              value={form.notes}
              onChange={updateForm}
              maxLength={500}
              rows={3}
              placeholder="Add any additional payment information..."
              className={textareaClass}
            />
            <p className="mt-1 text-right text-xs text-text-muted">
              {form.notes.length}/500
            </p>
          </Field>

          <button
            type="submit"
            disabled={submitting || !selectedMembership || availableBalance <= 0}
            className={`w-full ${primaryButtonClass}`}
          >
            {submitting ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Send size={17} />
            )}
            {submitting ? "Submitting..." : "Submit payment"}
          </button>
        </form>
      </Modal>
    </div>
  );
}