import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users,
  Wallet,
  Clock,
  Truck,
  AlertCircle,
  Package,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import memberService from "../../services/memberService";
import ProductThumb from "../../components/ui/ProductThumb";
import Skeleton, { StatCardSkeleton } from "../../components/ui/Skeleton";
import WelcomeCard from "../../components/member/WelcomeCard";
import { hasBeenWelcomed, markBrowseIntroSeen } from "../../utils/onboarding";

const STYLES = `
  @keyframes md-rise {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .md-rise {
    animation: md-rise 0.55s cubic-bezier(0.22, 1, 0.36, 1) both;
    animation-delay: var(--d, 0ms);
  }
  @media (prefers-reduced-motion: reduce) {
    .md-rise { animation: none; }
  }
`;

const statusStyles = {
  active: "bg-green-100 text-green-700",
  confirmed: "bg-green-100 text-green-700",
  completed: "bg-green-100 text-green-700",
  delivered: "bg-green-100 text-green-700",
  pending: "bg-amber-100 text-amber-700",
  ready: "bg-blue-100 text-blue-700",
  open: "bg-blue-100 text-blue-700",
  out_for_delivery: "bg-purple-100 text-purple-700",
  withdrawing: "bg-amber-100 text-amber-700",
  withdrawn: "bg-gray-100 text-gray-600",
  rejected: "bg-red-100 text-red-700",
  cancelled: "bg-red-100 text-red-700",
};

const formatCurrency = (value) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const formatWholeCurrency = (value) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const formatText = (value) => String(value || "").replaceAll("_", " ");

const getErrorMessage = (error) =>
  error?.response?.data?.message ||
  error?.message ||
  "Unable to load your dashboard. Please try again.";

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
      {formatText(value)}
    </span>
  );
}

// Same stat card as the admin pages.
function StatCard({ label, value, description, icon: Icon, index = 0 }) {
  return (
    <div
      className="md-rise group relative overflow-hidden rounded-2xl border border-primary-dark/15 bg-cream p-5 shadow-md transition duration-200 hover:-translate-y-0.5 hover:border-primary-dark hover:bg-primary-dark hover:shadow-lg hover:shadow-primary-dark/25"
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

function Section({ title, description, icon: Icon, index = 0, children }) {
  return (
    <section
      className="md-rise rounded-2xl border border-white/50 bg-cream p-4 shadow-md sm:p-6"
      style={{ "--d": `${280 + index * 90}ms` }}
    >
      <div className="mb-5 flex items-center justify-between gap-4">
        <div className="flex gap-4">
          <span className="w-1.5 shrink-0 rounded-full bg-primary" />
          <div>
            <h2 className="text-xl font-extrabold text-text">{title}</h2>
            <p className="text-sm text-text-muted">{description}</p>
          </div>
        </div>

        <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blush text-primary sm:flex">
          <Icon size={20} />
        </span>
      </div>

      {children}
    </section>
  );
}

function EmptyState({ icon: Icon = Package, message }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-white py-10 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary">
        <Icon size={26} />
      </span>
      <p className="max-w-xs text-sm text-text-muted">{message}</p>
    </div>
  );
}

// A row that matches the quick-action cards on the admin dashboard.
function Row({ product, icon: Icon, title, text, right }) {
  return (
    <div className="group flex items-center gap-4 rounded-2xl border border-line bg-white p-3 transition duration-200 hover:border-primary-dark hover:bg-primary-dark hover:text-white hover:shadow-lg hover:shadow-primary-dark/25 sm:px-5">
      {product ? (
        <ProductThumb product={product} size="h-12 w-12" />
      ) : (
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blush text-primary transition-colors duration-200 group-hover:bg-white/20 group-hover:text-white">
          <Icon size={20} />
        </span>
      )}

      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{title}</p>
        <p className="truncate text-sm text-text-muted transition-colors duration-200 group-hover:text-white/75">
          {text}
        </p>
      </div>

      <div className="shrink-0 text-right">{right}</div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 lg:space-y-8">
      <Skeleton className="h-10 w-72" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <StatCardSkeleton key={index} />
        ))}
      </div>

      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export default function MemberDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // Read once on mount: first visit says "Welcome", later visits "Welcome back".
  const [returning] = useState(() => hasBeenWelcomed(user));

  const [memberships, setMemberships] = useState([]);
  const [contributions, setContributions] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [membershipResponse, contributionResponse, deliveryResponse] =
        await Promise.all([
          memberService.getMyMemberships(),
          memberService.getMyContributions({ page: 1, limit: 5 }),
          memberService.getMyDeliveries(),
        ]);

      setMemberships(membershipResponse?.data?.memberships || []);
      setContributions(contributionResponse?.data?.contributions || []);
      setDeliveries(deliveryResponse?.data?.deliveries || []);
    } catch (err) {
      console.error("Member dashboard error:", err);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Contributions and deliveries reuse the product from the matching group.
  const productByGroup = useMemo(() => {
    const map = new Map();

    memberships.forEach((membership) => {
      const group = membership.group;
      const groupId = group?.id ?? membership.group_id;
      if (groupId == null) return;

      map.set(String(groupId), {
        name: group?.product?.name || group?.product?.title || group?.name,
        image: group?.product?.image_url || "",
      });
    });

    return map;
  }, [memberships]);

  const resolveProduct = (groupMember, fallbackGroupId) => {
    const group = groupMember?.group;
    const groupId = group?.id ?? groupMember?.group_id ?? fallbackGroupId;
    const mapped = productByGroup.get(String(groupId));

    return {
      name:
        group?.product?.name ||
        group?.product?.title ||
        mapped?.name ||
        group?.name ||
        "Purchasing group",
      image: group?.product?.image_url || mapped?.image || "",
    };
  };

  const activeMemberships = memberships.filter(
    (item) => item.status === "active"
  );

  const confirmedPayments = contributions
    .filter((item) => item.type === "payment" && item.status === "confirmed")
    .reduce((total, item) => total + Number(item.amount || 0), 0);

  const pendingPayments = contributions.filter(
    (item) => item.type === "payment" && item.status === "pending"
  ).length;

  const activeDeliveries = deliveries.filter(
    (item) =>
      !["delivered", "cancelled", "completed"].includes(
        String(item.status || "").toLowerCase()
      )
  ).length;

  const firstName = user?.full_name?.trim().split(/\s+/)[0] || "Member";

  if (loading) return <DashboardSkeleton />;

  // Data-driven, not signup-driven: anyone whose four stats are all zero
  // (new signup, or an older account with nothing active) gets the welcome
  // card instead of a row of zeros, every time they open the dashboard.
  const hasNoStats =
    activeMemberships.length === 0 &&
    confirmedPayments === 0 &&
    pendingPayments === 0 &&
    activeDeliveries === 0;

  const hasHistory =
    memberships.length > 0 || contributions.length > 0 || deliveries.length > 0;

  const showWelcome = !error && hasNoStats;
  // Nothing at all to list yet, so skip the three empty sections too.
  const showSections = !(showWelcome && !hasHistory);

  const handleBrowse = () => {
    markBrowseIntroSeen(user); // they're already heading to browse
    navigate("/member/browse");
  };

  return (
    <div className="space-y-6 lg:space-y-8">
      <style>{STYLES}</style>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {showWelcome && !hasHistory ? (
            <>
              <h1 className="text-2xl font-extrabold text-text sm:text-3xl">
                {returning ? "Welcome back" : "Welcome"}, {firstName}!
              </h1>
              <p className="mt-1 text-sm text-text-muted">
                Let's get you into your first group.
              </p>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-extrabold text-text sm:text-3xl">
                Welcome back, {firstName}!
              </h1>
              <p className="mt-1 text-sm text-text-muted">
                Here's an overview of your EasyBuy4Me activities.
              </p>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <div>
            <p>{error}</p>
            <button
              type="button"
              onClick={() => loadDashboard()}
              className="mt-2 font-semibold underline"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {showWelcome ? (
        <WelcomeCard name={firstName} onAction={handleBrowse} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            index={0}
            label="My Groups"
            value={<AnimatedNumber value={activeMemberships.length} />}
            description="Groups you're currently part of"
            icon={Users}
          />
          <StatCard
            index={1}
            label="Confirmed Payments"
            value={
              <AnimatedNumber
                value={confirmedPayments}
                format={formatWholeCurrency}
              />
            }
            description="Payments verified by the platform"
            icon={Wallet}
          />
          <StatCard
            index={2}
            label="Pending Payments"
            value={<AnimatedNumber value={pendingPayments} />}
            description="Payments awaiting verification"
            icon={Clock}
          />
          <StatCard
            index={3}
            label="Active Deliveries"
            value={<AnimatedNumber value={activeDeliveries} />}
            description="Deliveries not yet completed"
            icon={Truck}
          />
        </div>
      )}

      {showSections && (
        <>
          <Section
            index={0}
            icon={Users}
            title="My purchasing groups"
            description="Groups you've joined"
          >
            {memberships.length === 0 ? (
              <EmptyState
                icon={Users}
                message="You haven't joined any purchasing groups yet."
              />
            ) : (
              <div className="space-y-3">
                {memberships.slice(0, 5).map((membership) => {
                  const group = membership.group;
                  const product = {
                    name: group?.product?.name || group?.name || "Product",
                    image: group?.product?.image_url || "",
                  };

                  return (
                    <Row
                      key={membership.id}
                      product={product}
                      icon={Users}
                      title={group?.name || product.name || "Purchasing group"}
                      text={`${product.name} · ${membership.quantity || 0} unit(s) · Joined ${formatDate(
                        membership.joined_at
                      )}`}
                      right={<StatusBadge status={membership.status} />}
                    />
                  );
                })}
              </div>
            )}
          </Section>

          <Section
            index={1}
            icon={Wallet}
            title="Recent contributions"
            description="Your latest payment records"
          >
            {contributions.length === 0 ? (
              <EmptyState icon={Wallet} message="No contributions found yet." />
            ) : (
              <div className="space-y-3">
                {contributions.slice(0, 5).map((contribution) => {
                  const product = resolveProduct(contribution.groupMember);

                  return (
                    <Row
                      key={contribution.id}
                      product={product}
                      icon={Wallet}
                      title={product.name}
                      text={`${
                        contribution.groupMember?.group?.name ||
                        "Group contribution"
                      } · ${formatDate(
                        contribution.payment_date || contribution.createdAt
                      )}`}
                      right={
                        <div className="flex flex-col items-end gap-1">
                          <p className="font-extrabold">
                            {formatCurrency(contribution.amount)}
                          </p>
                          <StatusBadge status={contribution.status} />
                        </div>
                      }
                    />
                  );
                })}
              </div>
            )}
          </Section>

          <Section
            index={2}
            icon={Truck}
            title="Recent deliveries"
            description="Updates on your purchased items"
          >
            {deliveries.length === 0 ? (
              <EmptyState
                icon={Truck}
                message="You don't have any delivery records yet."
              />
            ) : (
              <div className="space-y-3">
                {deliveries.slice(0, 5).map((delivery) => {
                  const product = resolveProduct(
                    delivery.groupMember || delivery.order,
                    delivery.order?.group_id
                  );

                  return (
                    <Row
                      key={delivery.id}
                      product={product}
                      icon={Truck}
                      title={`Delivery #${delivery.id}`}
                      text={`${product.name} · ${
                        formatText(delivery.method) ||
                        "Delivery method not selected"
                      }`}
                      right={<StatusBadge status={delivery.status} />}
                    />
                  );
                })}
              </div>
            )}
          </Section>
        </>
      )}
    </div>
  );
}