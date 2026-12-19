import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Receipt,
  Send,
  Users,
  Wallet,
} from "lucide-react";

import memberService from "../../services/memberService";
import { useToast } from "../../context/ToastContext";
import { useCelebration } from "../../context/CelebrationContext";
import ProductThumb from "../../components/ui/ProductThumb";
import Skeleton, { StatCardSkeleton } from "../../components/ui/Skeleton";

const PAGE_STEP = 8;

const STYLES = `
  @keyframes mc-rise {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes mc-slide {
    from { background-position-x: 0; }
    to { background-position-x: 17px; }
  }
  .mc-rise {
    animation: mc-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
    animation-delay: var(--d, 0ms);
  }
  .mc-stripes {
    background-color: rgb(107 15 18 / 0.2);
    background-image: repeating-linear-gradient(
      45deg,
      rgb(107 15 18 / 0.6) 0 6px,
      rgb(107 15 18 / 0.2) 6px 12px
    );
    background-size: 17px 100%;
    animation: mc-slide 1s linear infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    .mc-rise { animation: none; }
    .mc-stripes { animation: none; }
  }
`;

const statusStyles = {
  confirmed: "bg-green-100 text-green-700",
  pending: "bg-amber-100 text-amber-700",
  rejected: "bg-red-100 text-red-700",
};

const historyTabs = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "rejected", label: "Rejected" },
];

const inputClass =
  "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary";

const formatCurrency = (value) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

const formatWholeCurrency = (value) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const formatDate = (date) => {
  if (!date) return "—";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "—";

  return parsed.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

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

function useReducedMotion() {
  const [reduced] = useState(
    () =>
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
  );

  return reduced;
}

// Counts up to the value, and glides from the old value to a new one.
function AnimatedNumber({ value, format = (number) => Math.round(number) }) {
  const reduced = useReducedMotion();
  const target = Number(value || 0);
  const currentRef = useRef(reduced ? target : 0);
  const [display, setDisplay] = useState(currentRef.current);

  useEffect(() => {
    if (reduced) {
      currentRef.current = target;
      setDisplay(target);
      return undefined;
    }

    const from = currentRef.current;
    const start = performance.now();
    const duration = 900;
    let frame;

    const tick = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = from + (target - from) * eased;

      currentRef.current = next;
      setDisplay(next);

      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(frame);
  }, [target, reduced]);

  return <>{format(display)}</>;
}

function StatusBadge({ status }) {
  const value = String(status || "unknown").toLowerCase();

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold capitalize ${
        statusStyles[value] || "bg-gray-100 text-gray-600"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {value}
    </span>
  );
}

// Same stat card as the admin pages.
function StatCard({ label, value, description, icon: Icon, index = 0 }) {
  return (
    <div
      className="mc-rise group relative overflow-hidden rounded-2xl border border-primary-dark/15 bg-cream p-5 shadow-md transition duration-200 hover:-translate-y-0.5 hover:border-primary-dark hover:bg-primary-dark hover:shadow-lg hover:shadow-primary-dark/25"
      style={{ "--d": `${index * 70}ms` }}
    >
      <Icon
        aria-hidden="true"
        strokeWidth={2.2}
        className="pointer-events-none absolute -bottom-5 -right-3 h-24 w-24 text-primary opacity-[0.07] transition duration-200 group-hover:text-white group-hover:opacity-10"
      />

      <div className="relative flex items-start justify-between gap-3">
        <h3 className="text-base font-bold text-text transition-colors duration-200 group-hover:text-white">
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

function SectionHeading({ title, description }) {
  return (
    <div className="flex gap-4">
      <span className="w-1.5 shrink-0 rounded-full bg-primary" />
      <div>
        <h2 className="text-xl font-extrabold text-text">{title}</h2>
        <p className="text-sm text-text-muted">{description}</p>
      </div>
    </div>
  );
}

function Field({ label, hint, as: Tag = "input", children, ...props }) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold text-text">
        {label}
        {hint && (
          <span className="ml-1 font-normal text-text-muted">({hint})</span>
        )}
      </label>
      <Tag
        className={Tag === "textarea" ? `${inputClass} resize-none` : inputClass}
        {...props}
      >
        {children}
      </Tag>
    </div>
  );
}

// Payment progress: solid = confirmed, striped = awaiting verification.
function PaymentProgress({ due, confirmed, pending, available }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 80);
    return () => clearTimeout(timer);
  }, []);

  const confirmedShare = due > 0 ? Math.min(100, (confirmed / due) * 100) : 0;
  const pendingShare =
    due > 0 ? Math.min(100 - confirmedShare, (pending / due) * 100) : 0;
  const covered = Math.round(confirmedShare + pendingShare);

  const rows = [
    {
      label: "Total due",
      value: due,
      swatch: <span className="h-3 w-3 rounded-full border border-line bg-white" />,
      className: "text-text",
    },
    {
      label: "Confirmed",
      value: confirmed,
      swatch: <span className="h-3 w-3 rounded-full bg-primary-dark" />,
      className: "text-primary-dark",
    },
    {
      label: "Awaiting verification",
      value: pending,
      swatch: <span className="mc-stripes h-3 w-3 rounded-full" />,
      className: "text-primary",
    },
    {
      label: "Available to submit",
      value: available,
      swatch: <span className="h-3 w-3 rounded-full bg-blush" />,
      className: "text-text",
    },
  ];

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-xs font-semibold text-text-muted">Payment progress</p>
        <p className="text-sm font-extrabold text-primary-dark">
          {covered}% covered
        </p>
      </div>

      <div
        className="mt-2 flex h-3 overflow-hidden rounded-full bg-blush"
        role="progressbar"
        aria-valuenow={covered}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Payment progress"
      >
        <div
          className="h-full bg-primary-dark transition-all duration-700 ease-out"
          style={{ width: ready ? `${confirmedShare}%` : "0%" }}
        />
        <div
          className="mc-stripes h-full transition-all duration-700 ease-out"
          style={{ width: ready ? `${pendingShare}%` : "0%" }}
        />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="min-w-0">
            <p className="flex items-center gap-2 text-xs font-semibold text-text-muted">
              {row.swatch}
              <span className="truncate">{row.label}</span>
            </p>
            <p className={`mt-1 break-words font-extrabold ${row.className}`}>
              {formatCurrency(row.value)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="space-y-6 lg:space-y-8">
      <Skeleton className="h-10 w-64" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <StatCardSkeleton key={index} />
        ))}
      </div>

      <Skeleton className="h-96 w-full" />
    </div>
  );
}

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

      let contributionList =
        contributionResponse?.data?.contributions || [];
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

  // Preselect the membership passed from My Groups. This runs once, so later
  // refreshes and submissions never overwrite the member's own choice.
  useEffect(() => {
    if (preselected.current || !requestedMembershipId) return;
    if (memberships.length === 0) return;

    preselected.current = true;

    const match = memberships.find(
      (membership) =>
        String(membership.id) === String(requestedMembershipId) &&
        membership.status === "active" &&
        membership.group?.status === "open"
    );

    if (match) {
      setForm((previous) => ({
        ...previous,
        membership_id: String(match.id),
      }));
    }
  }, [memberships, requestedMembershipId]);

  const membershipById = useMemo(
    () => new Map(memberships.map((item) => [String(item.id), item])),
    [memberships]
  );

  const activeMemberships = useMemo(
    () =>
      memberships.filter(
        (membership) =>
          membership.status === "active" && membership.group?.status === "open"
      ),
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

  const summary = useMemo(() => {
    const sumByStatus = (status) =>
      contributions
        .filter((item) => item.type === "payment" && item.status === status)
        .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    const outstanding = memberships
      .filter((membership) => membership.status === "active")
      .reduce(
        (sum, membership) =>
          sum +
          Math.max(
            0,
            Number(membership.amount_due || 0) -
              sumPayments(membership.id, ["confirmed"])
          ),
        0
      );

    return {
      totalPaid: sumByStatus("confirmed"),
      totalPending: sumByStatus("pending"),
      outstanding,
    };
  }, [contributions, memberships, sumPayments]);

  const selectedMembership = activeMemberships.find(
    (membership) => String(membership.id) === String(form.membership_id)
  );

  const selectedDue = Number(selectedMembership?.amount_due || 0);
  const selectedConfirmed = selectedMembership
    ? sumPayments(selectedMembership.id, ["confirmed"])
    : 0;
  const selectedPending = selectedMembership
    ? sumPayments(selectedMembership.id, ["pending"])
    : 0;
  const availableBalance = Math.max(
    0,
    selectedDue - selectedConfirmed - selectedPending
  );

  const updateForm = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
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
        `Your remaining amount available for submission is ${formatCurrency(
          availableBalance
        )}. This includes payments awaiting verification.`,
        "error"
      );
      return;
    }

    // Worked out before submitting, while the old history is still loaded.
    const isFirstPayment = !contributions.some(
      (item) => item.type === "payment"
    );
    const coversEverything = availableBalance - amount < 0.005;
    const celebrationData = {
      amount: formatCurrency(amount),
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

  const changeFilter = (value) => {
    setHistoryFilter(value);
    setVisibleCount(PAGE_STEP);
  };

  const countFor = (value) =>
    value === "all"
      ? contributions.length
      : contributions.filter((item) => item.status === value).length;

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-6 lg:space-y-8">
      <style>{STYLES}</style>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-text sm:text-3xl">
            Contributions
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            Track your group payments and submit new contributions.
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <div>
            <p>{error}</p>
            <button
              type="button"
              onClick={() => loadData()}
              className="mt-2 font-semibold underline"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          index={0}
          label="Total Paid"
          value={
            <AnimatedNumber
              value={summary.totalPaid}
              format={formatWholeCurrency}
            />
          }
          description="Confirmed payments"
          icon={CheckCircle2}
        />
        <StatCard
          index={1}
          label="Pending Payments"
          value={
            <AnimatedNumber
              value={summary.totalPending}
              format={formatWholeCurrency}
            />
          }
          description="Awaiting admin verification"
          icon={Clock}
        />
        <StatCard
          index={2}
          label="Outstanding Balance"
          value={
            <AnimatedNumber
              value={summary.outstanding}
              format={formatWholeCurrency}
            />
          }
          description="Remaining after confirmed payments"
          icon={Wallet}
        />
      </div>

      <section className="space-y-5 rounded-2xl border border-white/50 bg-cream p-4 shadow-md sm:p-6">
        <SectionHeading
          title="Make a contribution"
          description="Submit your payment details for admin verification."
        />

        {activeMemberships.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-white px-5 py-12 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary">
              <Users size={26} />
            </span>
            <p className="font-bold text-text">No groups accepting payments</p>
            <p className="max-w-sm text-sm text-text-muted">
              You currently have no active group memberships that are accepting
              contributions.
            </p>
            <Link
              to="/member/browse"
              className="mt-3 inline-flex rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90"
            >
              Browse products
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field
              label="Select group"
              as="select"
              name="membership_id"
              value={form.membership_id}
              onChange={updateForm}
              required
            >
              <option value="">Choose a group</option>
              {activeMemberships.map((membership) => (
                <option key={membership.id} value={membership.id}>
                  {getProduct(membership).name} · {membership.group?.name} · #
                  {membership.id}
                </option>
              ))}
            </Field>

            {selectedMembership && (
              <div className="rounded-2xl border border-line bg-white p-4">
                <div className="flex items-center gap-3">
                  <ProductThumb
                    product={getProduct(selectedMembership)}
                    size="h-14 w-14"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-bold text-text">
                      {getProduct(selectedMembership).name}
                    </p>
                    <p className="truncate text-xs text-text-muted">
                      {selectedMembership.group?.name} ·{" "}
                      {selectedMembership.quantity || 0} unit(s)
                    </p>
                  </div>
                </div>

                <div className="mt-5">
                  <PaymentProgress
                    due={selectedDue}
                    confirmed={selectedConfirmed}
                    pending={selectedPending}
                    available={availableBalance}
                  />
                </div>

                <p className="mt-4 text-xs text-text-muted">
                  Pending and confirmed payments are both deducted when
                  calculating the amount you can submit.
                </p>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Field
                  label="Amount (₦)"
                  type="number"
                  inputMode="decimal"
                  name="amount"
                  value={form.amount}
                  onChange={updateForm}
                  min="0.01"
                  max={availableBalance || undefined}
                  step="0.01"
                  placeholder="Enter amount"
                  required
                />
                {selectedMembership && availableBalance > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm((previous) => ({
                        ...previous,
                        amount: String(availableBalance),
                      }))
                    }
                    className="mt-2 text-xs font-bold text-primary-dark underline"
                  >
                    Pay full balance ({formatCurrency(availableBalance)})
                  </button>
                )}
              </div>

              <Field
                label="Payment method"
                as="select"
                name="method"
                value={form.method}
                onChange={updateForm}
                required
              >
                <option value="bank_transfer">Bank transfer</option>
                <option value="cash">Cash</option>
                <option value="pos">POS</option>
                <option value="other">Other</option>
              </Field>

              <Field
                label="Payment date"
                type="date"
                name="payment_date"
                value={form.payment_date}
                onChange={updateForm}
                max={today()}
                required
              />

              <Field
                label="Payment reference"
                hint="optional"
                name="reference"
                value={form.reference}
                onChange={updateForm}
                maxLength={80}
                placeholder="Transaction reference"
              />
            </div>

            <div>
              <Field
                label="Notes"
                hint="optional"
                as="textarea"
                name="notes"
                value={form.notes}
                onChange={updateForm}
                maxLength={500}
                rows={3}
                placeholder="Add any additional payment information..."
              />
              <p className="mt-1 text-right text-xs text-text-muted">
                {form.notes.length}/500
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={
                  submitting || !selectedMembership || availableBalance <= 0
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary-dark px-6 py-3.5 text-sm font-bold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                {submitting ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <Send size={17} />
                )}
                {submitting ? "Submitting..." : "Submit payment"}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="space-y-5 rounded-2xl border border-white/50 bg-cream p-4 shadow-md sm:p-6">
        <SectionHeading
          title="Contribution history"
          description="A record of all your submitted payments."
        />

        <div className="flex gap-6 overflow-x-auto border-b border-line">
          {historyTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => changeFilter(tab.value)}
              className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-semibold transition-colors ${
                historyFilter === tab.value
                  ? "border-primary-dark text-primary-dark"
                  : "border-transparent text-text-muted hover:text-primary"
              }`}
            >
              {tab.label}
              <span className="ml-1.5 text-xs opacity-70">
                {countFor(tab.value)}
              </span>
            </button>
          ))}
        </div>

        {filteredHistory.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-white px-5 py-12 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary">
              <Receipt size={26} />
            </span>
            <p className="font-bold text-text">No contributions found</p>
            <p className="max-w-sm text-sm text-text-muted">
              {contributions.length === 0
                ? "Your payment history will appear here after you submit your first payment."
                : "There are no payments with this status."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleHistory.map((item) => {
              const membership = membershipById.get(String(item.group_member_id));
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

              return (
                <article
                  key={item.id}
                  className="group rounded-2xl border border-line bg-white p-3 transition duration-200 hover:border-primary-dark hover:bg-primary-dark hover:text-white hover:shadow-lg hover:shadow-primary-dark/25 sm:px-5"
                >
                  <div className="flex items-center gap-3 sm:gap-4">
                    <ProductThumb product={product} size="h-12 w-12" />

                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{product.name}</p>
                      <p className="truncate text-xs text-text-muted transition-colors duration-200 group-hover:text-white/75">
                        Membership #{item.group_member_id} ·{" "}
                        {formatDate(item.payment_date || item.createdAt)}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <p className="font-extrabold">
                        {item.type === "refund" && "Refund: "}
                        {formatCurrency(item.amount)}
                      </p>
                      <StatusBadge status={item.status} />
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3 text-xs text-text-muted transition-colors duration-200 group-hover:border-white/20 group-hover:text-white/75">
                    <span className="capitalize">
                      Method: {String(item.method || "—").replaceAll("_", " ")}
                    </span>
                    <span className="break-all">
                      Reference: {item.reference || "—"}
                    </span>
                  </div>

                  {item.type === "payment" &&
                    item.status === "pending" &&
                    ["withdrawing", "withdrawn"].includes(
                      membership?.status || item.groupMember?.status
                    ) && (
                      <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-800 group-hover:bg-white/10 group-hover:text-white">
                        You are leaving this group. This payment is still waiting
                        for admin verification. Once it is confirmed, it is added
                        to your refund.
                      </p>
                    )}

                  {item.status === "rejected" && item.rejection_reason && (
                    <p className="mt-3 rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700">
                      Reason for rejection: {item.rejection_reason}
                    </p>
                  )}
                </article>
              );
            })}

            <div className="flex flex-col items-center justify-between gap-3 pt-2 text-sm text-text-muted sm:flex-row">
              <p>
                Showing {visibleHistory.length} of {filteredHistory.length}
              </p>

              {visibleCount < filteredHistory.length && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((count) => count + PAGE_STEP)}
                  className="w-full rounded-xl border border-line bg-white px-5 py-2.5 text-sm font-semibold text-text transition hover:bg-blush sm:w-auto"
                >
                  Show more
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}