import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  Package,
  ShoppingBag,
  Users,
  Wallet,
} from "lucide-react";

import Skeleton, { StatCardSkeleton } from "../../components/ui/Skeleton";
import LedGroups from "../../components/groups/LedGroups";
import {
  PaymentBadge,
  PaymentProgress,
} from "../../components/groups/PaymentStatus";
import useMyGroupStanding from "../../hooks/useMyGroupStanding";

const STYLES = `
  @keyframes mg-rise {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .mg-rise {
    animation: mg-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
    animation-delay: var(--d, 0ms);
  }
  @media (prefers-reduced-motion: reduce) {
    .mg-rise { animation: none; }
  }
`;

const statusStyles = {
  active: "bg-green-100 text-green-700",
  open: "bg-green-100 text-green-700",
  ordered: "bg-blue-100 text-blue-700",
  completed: "bg-purple-100 text-purple-700",
  withdrawing: "bg-amber-100 text-amber-700",
  full: "bg-amber-100 text-amber-700",
  withdrawn: "bg-gray-100 text-gray-600",
  closed: "bg-gray-100 text-gray-600",
  cancelled: "bg-red-100 text-red-700",
};

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));

const formatWholeCurrency = (amount) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));

const formatDate = (date) => {
  if (!date) return "Not available";

  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "Not available";

  return parsed.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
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
      {value.replaceAll("_", " ")}
    </span>
  );
}

// Same stat card as the admin pages.
function StatCard({ label, value, description, icon: Icon, index = 0 }) {
  return (
    <div
      className="mg-rise group relative overflow-hidden rounded-2xl border border-primary-dark/15 bg-cream p-5 shadow-md transition duration-200 hover:-translate-y-0.5 hover:border-primary-dark hover:bg-primary-dark hover:shadow-lg hover:shadow-primary-dark/25"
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

function InfoTile({ label, value, highlight = false }) {
  return (
    <div
      className={`rounded-xl border p-3 ${
        highlight
          ? "border-green-200 bg-green-50"
          : "border-line bg-white"
      }`}
    >
      <p className="text-xs font-semibold text-text-muted">{label}</p>
      <p
        className={`mt-1 break-words text-sm font-extrabold ${
          highlight ? "text-green-700" : "text-text"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function ProductImage({ product }) {
  const [failedImage, setFailedImage] = useState("");
  const image = product.image_url;

  return image && image !== failedImage ? (
    <img
      src={image}
      alt={product.name || "Product"}
      loading="lazy"
      onError={() => setFailedImage(image)}
      className="h-full w-full object-cover"
    />
  ) : (
    <div className="flex h-full w-full items-center justify-center bg-blush text-primary">
      <Package size={44} strokeWidth={1.4} />
    </div>
  );
}

function MembershipCard({ standing, index }) {
  const { membership, state } = standing;
  const group = membership.group || {};
  const product = group.product || {};

  const canContribute =
    membership.status === "active" && group.status === "open";
  const canViewGroup = ["active", "withdrawing"].includes(membership.status);

  const settled = state === "paid" || state === "submitted";

  let actionLabel = "View contributions";
  if (!settled && canContribute) {
    actionLabel = state === "partial" ? "Pay balance" : "Make a contribution";
  }
  const actionIsPrimary = !settled && canContribute;

  return (
    <article
      className="mg-rise overflow-hidden rounded-2xl border border-line bg-white shadow-sm transition duration-200 hover:border-primary-dark hover:shadow-lg hover:shadow-primary-dark/15"
      style={{ "--d": `${Math.min(index, 6) * 70}ms` }}
    >
      <div className="flex flex-col sm:flex-row">
        <div className="aspect-[16/9] w-full shrink-0 overflow-hidden bg-blush sm:aspect-auto sm:min-h-44 sm:w-44">
          <ProductImage product={product} />
        </div>

        <div className="min-w-0 flex-1 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="break-words text-lg font-extrabold text-text">
                {product.name || "Product"}
              </h3>
              <p className="mt-1 break-words text-sm text-text-muted">
                {group.name || "Purchasing group"}
              </p>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-1.5">
              <StatusBadge status={membership.status} />
              <PaymentBadge state={state} />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <InfoTile
              label="Quantity reserved"
              value={`${membership.quantity || 0} ${product.unit || "unit(s)"}`}
            />
            <InfoTile label="Group price" value={formatCurrency(group.bulk_price)} />
            <InfoTile
              label="Total amount due"
              value={formatCurrency(standing.due)}
            />
            <InfoTile
              label="Amount paid"
              value={formatCurrency(standing.submitted)}
              highlight={state === "paid"}
            />
          </div>

          <div className="mt-4">
            <PaymentProgress standing={standing} />
          </div>

          <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-text-muted">
              <span className="flex items-center gap-2">
                <Users size={14} />
                Group
                <StatusBadge status={group.status} />
              </span>

              <span className="flex items-center gap-1.5">
                <CalendarDays size={14} />
                Joined {formatDate(membership.joined_at)}
              </span>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              {settled && (
                <span
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold sm:w-auto ${
                    state === "paid"
                      ? "bg-green-100 text-green-700"
                      : "bg-amber-100 text-amber-700"
                  }`}
                >
                  {state === "paid" ? (
                    <CheckCircle2 size={16} />
                  ) : (
                    <Clock size={16} />
                  )}
                  {state === "paid"
                    ? `Paid · ${formatCurrency(standing.confirmed)}`
                    : `Payment submitted · ${formatCurrency(standing.submitted)}`}
                </span>
              )}

              {canViewGroup && (
                <Link
                  to={`/member/groups/${membership.group_id}`}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-primary-dark px-4 py-2.5 text-sm font-semibold text-primary-dark transition hover:bg-blush sm:w-auto"
                >
                  <Eye size={16} />
                  View group
                </Link>
              )}

              <Link
                to={`/member/contributions?membership_id=${membership.id}`}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition sm:w-auto ${
                  actionIsPrimary
                    ? "bg-primary-dark text-white hover:opacity-90"
                    : "border border-primary-dark text-primary-dark hover:bg-blush"
                }`}
              >
                <Wallet size={16} />
                {actionLabel}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function PageSkeleton() {
  return (
    <div className="space-y-6 lg:space-y-8">
      <Skeleton className="h-10 w-64" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <StatCardSkeleton key={index} />
        ))}
      </div>

      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export default function MyGroups() {
  const { memberships, byMembershipId, loading, error, refresh } =
    useMyGroupStanding();

  const totalGroups = memberships.length;

  const activeGroups = memberships.filter(
    (membership) => membership.status === "active"
  ).length;

  const totalUnits = memberships.reduce(
    (total, membership) => total + Number(membership.quantity || 0),
    0
  );

  const standings = memberships
    .map((membership) => byMembershipId.get(String(membership.id)))
    .filter(Boolean);

  const totalAmountDue = standings.reduce(
    (total, standing) => total + standing.due,
    0
  );

  const totalPaid = standings.reduce(
    (total, standing) => total + standing.submitted,
    0
  );

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-6 lg:space-y-8">
      <style>{STYLES}</style>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-text sm:text-3xl">
            My Groups
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            Manage and track the purchasing groups you have joined.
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
              onClick={() => refresh()}
              className="mt-2 font-semibold underline"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          index={0}
          label="Total Groups"
          value={<AnimatedNumber value={totalGroups} />}
          description="Groups you have joined"
          icon={ShoppingBag}
        />
        <StatCard
          index={1}
          label="Active Memberships"
          value={<AnimatedNumber value={activeGroups} />}
          description="Currently active"
          icon={Users}
        />
        <StatCard
          index={2}
          label="Units Reserved"
          value={<AnimatedNumber value={totalUnits} />}
          description="Total units across groups"
          icon={Package}
        />
        <StatCard
          index={3}
          label="Total Amount Due"
          value={
            <AnimatedNumber value={totalAmountDue} format={formatWholeCurrency} />
          }
          description={`${formatWholeCurrency(totalPaid)} paid so far`}
          icon={Wallet}
        />
      </div>

      <LedGroups basePath="/member/groups" hideWhenEmpty />

      <section className="space-y-5 rounded-2xl border border-white/50 bg-cream p-4 shadow-md sm:p-6">
        <div className="flex gap-4">
          <span className="w-1.5 shrink-0 rounded-full bg-primary" />
          <div>
            <h2 className="text-xl font-extrabold text-text">
              Your memberships
            </h2>
            <p className="text-sm text-text-muted">
              {totalGroups} {totalGroups === 1 ? "group" : "groups"}
            </p>
          </div>
        </div>

        {memberships.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-white px-5 py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary">
              <ShoppingBag size={26} />
            </span>
            <p className="font-bold text-text">
              You haven't joined any groups yet
            </p>
            <p className="max-w-sm text-sm text-text-muted">
              Browse available products and join a purchasing group to start
              enjoying bulk purchase prices.
            </p>
            <Link
              to="/member/browse"
              className="mt-3 inline-flex rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90"
            >
              Browse products
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {standings.map((standing, index) => (
              <MembershipCard
                key={standing.membership.id}
                standing={standing}
                index={index}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}