// pages/group-leader/Dashboard.jsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Crown,
  FileText,
  Hourglass,
  Plus,
  Search,
  ShoppingBag,
  Truck,
  Undo2,
  Users,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import groupLeaderService from "../../services/groupLeaderService";
import memberService from "../../services/memberService";
import useLoad from "../../components/group-leader/useLoad";
import useMyGroupStanding, {
  isJoinedMembership,
} from "../../hooks/useMyGroupStanding";
import ProductThumb from "../../components/ui/ProductThumb";
import Skeleton from "../../components/ui/Skeleton";
import {
  BuyingIllustration,
  ILLUSTRATION_STYLES,
} from "../../components/member/WelcomeCard";
import { PaymentBadge } from "../../components/groups/PaymentStatus";
import { InstallCard } from "../../components/member/PwaBanners";
import {
  Card,
  ErrorBanner,
  IconTile,
  ProductPhoto,
  ProgressBar,
  RowGroup,
  SectionHeader,
  StatusPill,
} from "../../components/member/ui";
import { hasBeenWelcomed, markWelcomed } from "../../utils/onboarding";
import {
  markWelcomeShown,
  shouldShowWelcome,
} from "../../utils/welcomeSession";
import { firstNameOf, formatDate, money } from "../../utils/memberFormat";

const CARD = "shadow-[0_1px_2px_rgba(0,0,0,0.05)]";

// The Categories row shows the newest categories, one row of five.
const CATEGORY_LIMIT = 5;

// Where a product opens. Change this one line if your product page for
// group leaders lives at a different path.
const productPath = (id) => `/group-leader/products/${id}`;

// Which group tab each kind of action belongs to.
const TAB_FOR = {
  pay_own_share: "payments",
  unpaid_members: "members",
  find_replacement: "withdrawals",
  replacement_overdue: "withdrawals",
  admin_needs_information: "withdrawals",
  confirm_reduction: "withdrawals",
};

const percent = (value, total) =>
  total > 0 ? Math.min(100, (value / total) * 100) : 0;

const timeOf = (product) =>
  new Date(product.createdAt || product.created_at || 0).getTime() || 0;

// True when product `a` was added after product `b` (the product id breaks a
// tie in dates). A missing product is always older.
const isNewer = (a, b) => {
  if (!b) return Boolean(a);
  if (!a) return false;

  const byTime = timeOf(a) - timeOf(b);
  if (byTime !== 0) return byTime > 0;

  return Number(a.id) > Number(b.id);
};

// Whole days from today to a date (negative = passed).
const daysLeft = (value) => {
  if (!value) return null;
  const due = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(due.getTime())) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((due - today) / 86400000);
};

const daysText = (days) => {
  if (days == null) return null;
  if (days < 0) return "Overdue";
  if (days === 0) return "Due today";
  return `${days} ${days === 1 ? "day" : "days"} left`;
};

// Turns an open group from the API into what the cards need, including the
// "% off" saving against the product's regular price.
function buildGroupCard(group, productById) {
  const productId = group.product_id ?? group.product?.id;
  const product = group.product || productById.get(String(productId)) || {};

  const target = Number(group.target_quantity || 0);
  const rawReserved =
    group.reserved_quantity ??
    group.units_reserved ??
    group.joined_quantity ??
    group.quantity_reserved;
  const reserved = rawReserved == null ? null : Number(rawReserved);

  const bulk = Number(group.bulk_price || 0);
  const regular = Number(group.regular_price || product.regular_price || 0);

  return {
    id: group.id,
    name: group.name,
    productId,
    productName: product.name || group.name,
    image: product.image_url || "",
    bulk,
    regular,
    saving:
      regular > 0 && bulk > 0 && bulk < regular
        ? Math.round(((regular - bulk) / regular) * 100)
        : 0,
    reserved,
    target,
    pct:
      reserved != null && target > 0
        ? Math.min(100, Math.round((reserved / target) * 100))
        : null,
    days: daysLeft(group.payment_deadline),
  };
}

// Finds the dashboard payload whether the service returns the bare payload,
// the response body, or the whole response.
const unwrap = (body) => {
  let node = body;

  for (let depth = 0; depth < 3 && node; depth += 1) {
    if (node.stats) return node;
    node = node.data;
  }

  return null;
};

// Starts in a loading state, so the screen never shows an empty dashboard
// before the real data has arrived, and refreshes when you come back to it.
function useDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError("");
    }

    try {
      const payload = unwrap(await groupLeaderService.getDashboard());
      if (!alive.current) return;

      if (!payload) {
        throw new Error("The dashboard returned an unexpected response.");
      }

      setData(payload);
      setError("");
    } catch (err) {
      if (alive.current && !silent) {
        setError(
          err?.response?.data?.message ||
            err?.message ||
            "Unable to load your dashboard. Please try again."
        );
      }
    } finally {
      if (alive.current && !silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") load({ silent: true });
    };

    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  return { data, error, loading, reload: () => load() };
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-full rounded-2xl" />
      <Skeleton className="h-44 w-full rounded-3xl" />
      <div className="grid grid-cols-5 gap-3">
        {Array.from({ length: CATEGORY_LIMIT }, (_, index) => (
          <Skeleton key={index} className="aspect-square w-full rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-40 w-full rounded-2xl" />
    </div>
  );
}

const HERO_STYLES = `
  @keyframes hb-float {
    0%, 100% { transform: translate(0, 0) scale(1); }
    50% { transform: translate(-10px, 12px) scale(1.08); }
  }
  @keyframes hb-shine {
    0%   { transform: translateX(-130%) skewX(-20deg); }
    60%, 100% { transform: translateX(300%) skewX(-20deg); }
  }
  .hb-blob { animation: hb-float 9s ease-in-out infinite; }
  .hb-shine::after {
    content: "";
    position: absolute;
    inset: 0;
    width: 40%;
    background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.4), transparent);
    animation: hb-shine 3.4s ease-in-out infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    .hb-blob, .hb-shine::after { animation: none; }
  }
`;

// The banner under the search bar: same design as the member dashboard. The
// headline and the cart scene sit side by side, and the "Browse products"
// button sits underneath, so it always has room on one line.
function HeroBanner() {
  return (
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blush via-cream to-blush/50 p-5 sm:p-6">
      <style>
        {ILLUSTRATION_STYLES}
        {HERO_STYLES}
      </style>

      <span className="hb-blob pointer-events-none absolute -right-14 -top-14 h-48 w-48 rounded-full bg-primary/10" />
      <span
        className="hb-blob pointer-events-none absolute -bottom-20 left-1/4 h-40 w-40 rounded-full bg-primary/[0.07]"
        style={{ animationDelay: "-4s" }}
      />

      <div className="relative">
        <div className="flex items-center gap-1">
          <div className="min-w-0 flex-1">
            <h1 className="text-[22px] font-extrabold leading-[1.15] tracking-tight text-text sm:text-[28px]">
              What will your group buy?
            </h1>
            <p className="mt-2 text-[13px] leading-5 text-text-muted">
              Pick a product, create a buying group and invite buyers to pay
              less together.
            </p>
          </div>

          <BuyingIllustration className="-mr-2 w-[8.75rem] shrink-0 sm:w-[12rem]" />
        </div>

        <Link
          to="/group-leader/browse"
          className="hb-shine relative mt-4 inline-flex h-11 items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-full bg-primary-dark px-6 text-sm font-bold text-white shadow-md shadow-primary-dark/25 transition active:scale-95"
        >
          <ShoppingBag size={16} className="shrink-0" />
          Browse products
        </Link>
      </div>
    </section>
  );
}

// Same compact welcome as the member app, shown once right after login.
// First time: "Welcome, Name!"  After that: "Good to have you back, Name!"
function LeaderWelcome({ name }) {
  const { user } = useAuth();
  const userId = user?.id;

  const [returning, setReturning] = useState(false);
  const checkedFor = useRef(null);

  useEffect(() => {
    if (userId == null) return;
    if (checkedFor.current === userId) return;

    checkedFor.current = userId;
    setReturning(hasBeenWelcomed({ id: userId }));
    markWelcomed({ id: userId });
  }, [userId]);

  const greeting = returning ? "Good to have you back" : "Welcome";

  return (
    <section className="flex flex-col items-center px-2 pb-1 pt-2 text-center">
      <style>{ILLUSTRATION_STYLES}</style>

      <BuyingIllustration />

      <h2
        className="wc-rise mt-1 text-[22px] font-extrabold leading-tight tracking-tight text-text"
        style={{ "--d": "0.1s" }}
      >
        {name ? `${greeting}, ${name}!` : `${greeting}!`}
      </h2>
      <p
        className="wc-rise mt-1.5 max-w-[16rem] text-sm leading-5 text-text-muted"
        style={{ "--d": "0.2s" }}
      >
        Pick a product, create a buying group and invite buyers to pay less
        together.
      </p>

      <Link
        to="/group-leader/browse"
        style={{ "--d": "0.3s" }}
        className="wc-rise wc-pulse mt-4 flex h-11 items-center justify-center gap-2 rounded-full bg-primary-dark px-7 text-sm font-bold text-white transition active:scale-[0.98] active:opacity-90"
      >
        <ShoppingBag size={17} />
        Browse products
      </Link>
    </section>
  );
}

// Round-cornered tiles like a shop app. Each shows the newest product in that
// category.
function CategoryGrid({ categories }) {
  if (categories.length === 0) return null;

  return (
    <section>
      <SectionHeader title="Categories" to="/group-leader/browse" />
      <ul className="grid grid-cols-5 gap-x-2 gap-y-4">
        {categories.map((category) => (
          <li key={category.name}>
            <Link
              to={`/group-leader/browse?category=${encodeURIComponent(category.name)}`}
              className="group flex flex-col items-center gap-1.5 text-center"
            >
              <span
                className={`flex aspect-square w-full max-w-[3.75rem] items-center justify-center overflow-hidden rounded-2xl bg-[#f7f2ec] transition group-active:scale-90 ${CARD}`}
              >
                {category.image ? (
                  <img
                    src={category.image}
                    alt=""
                    loading="lazy"
                    className="img-blend h-full w-full object-contain p-1.5"
                  />
                ) : (
                  <span className="text-lg font-extrabold text-primary-dark">
                    {category.name.charAt(0).toUpperCase()}
                  </span>
                )}
              </span>
              <span className="w-full truncate text-[11px] font-medium text-text">
                {category.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Same size as a Popular products card: two fit on a phone screen, and on
// desktop they sit in the same grid.
function OpenGroupCard({ card }) {
  const left = daysText(card.days);
  const info = [card.pct != null ? `${card.pct}% filled` : null, left]
    .filter(Boolean)
    .join(" · ");

  return (
    <Link
      to={
        card.productId != null
          ? productPath(card.productId)
          : "/group-leader/browse"
      }
      className={`flex w-[calc(50%-0.375rem)] shrink-0 snap-start flex-col overflow-hidden rounded-2xl bg-white transition active:scale-[0.98] lg:w-auto ${CARD}`}
    >
      <div className="relative">
        <ProductPhoto
          src={card.image}
          alt={card.productName}
          fit="contain"
          className="aspect-[4/3] w-full rounded-none"
        />
        {card.saving > 0 && (
          <span className="absolute left-2 top-2 rounded-full bg-green-600 px-2 py-0.5 text-[10px] font-bold text-white">
            {card.saving}% off
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-3">
        <p className="line-clamp-1 text-[13px] font-bold leading-5 text-text">
          {card.name}
        </p>
        <p className="truncate text-[11px] text-text-muted">
          {card.productName}
        </p>

        <p className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-lg font-extrabold leading-tight text-text">
            {money(card.bulk)}
          </span>
          {card.regular > card.bulk && (
            <span className="text-xs text-text-muted line-through">
              {money(card.regular)}
            </span>
          )}
        </p>

        {info && (
          <div className="mt-2">
            {card.pct != null && <ProgressBar confirmed={card.pct} />}
            <p
              className={`text-[11px] font-semibold text-text-muted ${
                card.pct != null ? "mt-1" : ""
              }`}
            >
              {info}
            </p>
          </div>
        )}

        <span className="mt-auto flex h-9 items-center justify-center rounded-xl bg-primary-dark text-[13px] font-bold text-white">
          Join group
        </span>
      </div>
    </Link>
  );
}

// The whole product picture is shown (object-contain), never cropped. Shows
// "Up to X% off" and the group price when the product has open groups.
function PopularCard({ product, stats }) {
  const regular = Number(product.regular_price || 0);

  return (
    <Link
      to={productPath(product.id)}
      className={`flex min-w-0 flex-col overflow-hidden rounded-2xl bg-white transition active:scale-[0.98] ${CARD}`}
    >
      <div className="relative">
        <ProductPhoto
          src={product.image_url}
          alt={product.name}
          fit="contain"
          className="aspect-[4/3] w-full rounded-none"
        />
        {stats?.saving > 0 && (
          <span className="absolute left-2 top-2 rounded-full bg-green-600 px-2.5 py-1 text-[11px] font-bold text-white">
            Up to {stats.saving}% off
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-3">
        <p className="line-clamp-2 min-h-10 text-[13px] font-bold leading-5 text-text">
          {product.name}
        </p>

        {stats?.minBulk > 0 ? (
          <>
            <p className="mt-1 text-[11px] text-text-muted">Group price from</p>
            <p className="text-lg font-extrabold leading-tight text-text">
              {money(stats.minBulk)}
            </p>
            {regular > stats.minBulk && (
              <p className="text-xs text-text-muted line-through">
                {money(regular)}
              </p>
            )}
            <p className="mt-1 text-xs font-semibold text-primary-dark">
              {stats.count} open {stats.count === 1 ? "group" : "groups"}
            </p>
          </>
        ) : (
          <>
            <p className="mt-1 text-[11px] text-text-muted">Regular price</p>
            <p className="text-lg font-extrabold leading-tight text-text">
              {money(regular)}
              <span className="text-[11px] font-medium text-text-muted">
                {" "}
                / {product.unit}
              </span>
            </p>
            <p className="mt-1 text-xs text-text-muted">No open group yet</p>
          </>
        )}
      </div>
    </Link>
  );
}

// One line in the To do list. The message wraps (up to two lines) instead of
// being cut off.
function TodoRow({ to, icon: Icon, tone, title, subtitle }) {
  const body = (
    <>
      <IconTile icon={Icon} tone={tone} size="h-11 w-11" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-text">{title}</p>
        <p className="mt-0.5 line-clamp-2 text-[13px] leading-5 text-text-muted">
          {subtitle}
        </p>
      </div>
      {to && <ChevronRight size={18} className="shrink-0 text-gray-300" />}
    </>
  );

  const base =
    "-mx-4 flex min-h-14 w-[calc(100%+2rem)] items-center gap-3 border-b border-line/70 px-4 py-3 last:border-b-0";

  return to ? (
    <Link
      to={to}
      className={`${base} text-left transition-colors [-webkit-tap-highlight-color:transparent] active:bg-black/5`}
    >
      {body}
    </Link>
  ) : (
    <div className={base}>{body}</div>
  );
}

// One number with a coloured icon, a clear label, and a red highlight when
// something needs attention.
function StatTile({ label, value, icon: Icon, tone, alert }) {
  const hot = alert && Number(value) > 0;

  return (
    <div
      className={`min-w-0 rounded-2xl p-4 ${CARD} ${
        hot ? "bg-red-50" : "bg-white"
      }`}
    >
      <IconTile icon={Icon} tone={hot ? "red" : tone} size="h-10 w-10" />
      <p className="mt-3 text-[28px] font-extrabold leading-none tracking-tight text-text">
        {value}
      </p>
      <p className="mt-1.5 text-xs font-semibold text-text-muted">{label}</p>
    </div>
  );
}

// A purchase the leader has joined. With a single purchase the card spans the
// full width; with several they swipe sideways and the next one peeks in.
function PurchaseCard({ standing, wide, own }) {
  const { membership, due, confirmed, pending, submitted, state } = standing;
  const group = membership.group || {};
  const product = group.product || {};
  const paidPercent = Math.round(percent(submitted, due));

  const canViewGroup = ["active", "withdrawing"].includes(membership.status);
  const to = canViewGroup
    ? `/group-leader/groups/${membership.group_id ?? group.id}`
    : `${own}/contributions?membership_id=${membership.id}`;

  return (
    <Link
      to={to}
      className={`flex min-w-0 shrink-0 snap-start flex-col rounded-2xl bg-white p-4 transition active:scale-[0.99] lg:w-auto ${CARD} ${
        wide ? "w-full" : "w-[84%] max-w-[19rem]"
      }`}
    >
      <div className="flex items-start gap-3">
        <ProductThumb
          product={{
            name: product.name || group.name,
            image: product.image_url || "",
          }}
          size="h-12 w-12"
        />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[15px] font-bold leading-5 text-text">
            {product.name || group.name || "Product"}
          </p>
          <p className="truncate text-xs text-text-muted">
            {group.name || "Purchasing group"} · {membership.quantity || 0}{" "}
            unit(s)
          </p>
        </div>
        <PaymentBadge state={state} />
      </div>

      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-text-muted">Paid</p>
          <p className="truncate text-xl font-extrabold leading-tight text-text">
            {money(submitted)}
          </p>
        </div>
        <div className="min-w-0 text-right">
          <p className="text-[11px] font-medium text-text-muted">Total</p>
          <p className="truncate text-sm font-bold text-text">{money(due)}</p>
        </div>
      </div>

      <ProgressBar
        className="mt-2.5"
        confirmed={percent(confirmed, due)}
        pending={percent(pending, due)}
      />
      <p className="mt-1.5 text-xs font-semibold text-text-muted">
        {paidPercent}% paid
      </p>

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
        <span className="truncate text-xs text-text-muted">
          Joined {formatDate(membership.joined_at)}
        </span>
        <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold text-primary-dark">
          View details
          <ChevronRight size={14} />
        </span>
      </div>
    </Link>
  );
}

// A group the leader runs. Built exactly like the purchase card above, so the
// two look the same and behave the same: full width when alone, swipeable and
// never wider than the screen when there are several.
function GroupCard({ group, wide }) {
  const paid = Number(group.money?.net_confirmed || 0);
  const due = Number(group.money?.amount_due || 0);
  const product = group.product || {};
  // A request still waiting for Admin's price has no payments to show yet.
  const approval = group.approval_status || "approved";
  const waiting = approval !== "approved";

  return (
    <Link
      to={`/group-leader/groups/${group.id}`}
      className={`flex min-w-0 shrink-0 snap-start flex-col rounded-2xl bg-white p-4 transition active:scale-[0.99] lg:w-auto ${CARD} ${
        wide ? "w-full" : "w-[84%] max-w-[19rem]"
      }`}
    >
      <div className="flex items-start gap-3">
        <ProductThumb
          product={{
            name: product.name || group.name,
            image: product.image_url || "",
          }}
          size="h-12 w-12"
        />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[15px] font-bold leading-5 text-text">
            {group.name}
          </p>
          <p className="truncate text-xs text-text-muted">
            {product.name || "Purchasing group"}
          </p>
        </div>
        <span className="shrink-0">
          {waiting ? (
            <StatusPill
              status={approval === "pending" ? "pending" : "rejected"}
              label={approval === "pending" ? "Awaiting approval" : "Declined"}
            />
          ) : (
            <StatusPill status={group.status} />
          )}
        </span>
      </div>

      {waiting ? (
        <p className="mt-4 text-sm leading-5 text-text-muted">
          {approval === "pending"
            ? "Admin will set this group's price and open it to members."
            : group.approval_note || "Admin declined this request."}
        </p>
      ) : (
        <>
          <div className="mt-4 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-text-muted">Paid</p>
              <p className="truncate text-xl font-extrabold leading-tight text-text">
                {money(paid)}
              </p>
            </div>
            <div className="min-w-0 text-right">
              <p className="text-[11px] font-medium text-text-muted">
                Total due
              </p>
              <p className="truncate text-sm font-bold text-text">
                {money(due)}
              </p>
            </div>
          </div>

          <ProgressBar className="mt-2.5" confirmed={percent(paid, due)} />
          <p className="mt-1.5 text-xs font-semibold text-text-muted">
            {Math.round(percent(paid, due))}% paid
          </p>

          <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
            <span className="truncate text-xs text-text-muted">
              {group.reserved_quantity} of {group.target_quantity} units ·{" "}
              {group.orders_placed} order(s) placed
            </span>
            <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold text-primary-dark">
              Manage
              <ChevronRight size={14} />
            </span>
          </div>
        </>
      )}
    </Link>
  );
}

// Shortcuts for the desktop side column.
function QuickActions({ own, className = "" }) {
  const actions = [
    { label: "Request a group", icon: Plus, to: "/group-leader/browse" },
    { label: "Orders", icon: FileText, to: `${own}/orders` },
    { label: "Deliveries", icon: Truck, to: `${own}/deliveries` },
    { label: "Withdraw", icon: Undo2, to: `${own}/withdrawals` },
  ];

  return (
    <nav aria-label="Quick actions" className={className}>
      <ul className="grid grid-cols-4 gap-2">
        {actions.map(({ label, icon: Icon, to }) => (
          <li key={label}>
            <Link
              to={to}
              className="group flex flex-col items-center gap-2 py-1 text-center"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary-dark transition group-active:scale-90">
                <Icon size={24} />
              </span>
              <span className="text-xs font-semibold text-text">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// Phones: swipe sideways. Desktop: a normal grid.
const carouselClass =
  "-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-2 lg:overflow-visible lg:px-0 xl:grid-cols-3 [&::-webkit-scrollbar]:hidden";

// Open groups use the same columns as the Popular products grid.
const openGroupsClass =
  "-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0 xl:grid-cols-4 [&::-webkit-scrollbar]:hidden";

// One card fills the row; several become a swipeable row. The single-card
// grid has an explicit column, so a long name can never push it off screen.
const listClass = (count) =>
  count === 1 ? "grid grid-cols-1 gap-3 lg:grid-cols-2" : carouselClass;

export default function GroupLeaderDashboard() {
  const { user } = useAuth();
  const own = user?.role === "group_leader" ? "/group-leader" : "/member";

  const { data, error, loading, reload } = useDashboard();
  const productsLoad = useLoad(() => groupLeaderService.getProducts());
  const standing = useMyGroupStanding();

  // Open groups anyone can join (same list the member dashboard uses).
  const [openGroups, setOpenGroups] = useState([]);

  useEffect(() => {
    let active = true;

    memberService
      .getGroups({ status: "open", page: 1, limit: 50 })
      .then((response) => {
        if (!active) return;
        const list = response?.data?.groups;
        setOpenGroups(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        /* the section simply stays hidden if the list can't be loaded */
      });

    return () => {
      active = false;
    };
  }, []);

  // The welcome message appears once, right after logging in.
  const [welcomeOpen] = useState(() => shouldShowWelcome(user));

  useEffect(() => {
    markWelcomeShown(user);
  }, [user]);

  const products = useMemo(() => {
    const raw = productsLoad.data;
    return Array.isArray(raw) ? raw : raw?.products || [];
  }, [productsLoad.data]);

  // The 5 newest categories (ranked by their most recently added product),
  // each tile showing that category's newest product picture.
  const categories = useMemo(() => {
    const map = new Map();

    products.forEach((product) => {
      const name = String(product.category || "").trim();
      if (!name) return;

      const entry = map.get(name) || { name, newest: null, latest: null };

      if (isNewer(product, entry.newest)) entry.newest = product;
      if (product.image_url && isNewer(product, entry.latest)) {
        entry.latest = product;
      }

      map.set(name, entry);
    });

    return [...map.values()]
      .sort((a, b) =>
        isNewer(a.newest, b.newest) ? -1 : isNewer(b.newest, a.newest) ? 1 : 0
      )
      .slice(0, CATEGORY_LIMIT)
      .map((entry) => ({
        name: entry.name,
        image: entry.latest?.image_url || "",
      }));
  }, [products]);

  const productById = useMemo(
    () => new Map(products.map((product) => [String(product.id), product])),
    [products]
  );

  // Cheapest open group and biggest saving for each product.
  const productStats = useMemo(() => {
    const map = new Map();

    openGroups.forEach((group) => {
      const card = buildGroupCard(group, productById);
      if (card.productId == null) return;

      const key = String(card.productId);
      const entry = map.get(key) || { count: 0, minBulk: 0, saving: 0 };

      entry.count += 1;
      entry.saving = Math.max(entry.saving, card.saving);
      if (card.bulk > 0 && (entry.minBulk === 0 || card.bulk < entry.minBulk)) {
        entry.minBulk = card.bulk;
      }

      map.set(key, entry);
    });

    return map;
  }, [openGroups, productById]);

  // Open groups this leader neither runs nor has joined. When the API reports
  // how full a group is, the fullest come first; otherwise the ones closing
  // soonest.
  const groupCards = useMemo(() => {
    const led = new Set((data?.groups || []).map((group) => String(group.id)));

    const cards = openGroups
      .filter(
        (group) =>
          !led.has(String(group.id)) &&
          !standing.byGroupId.has(String(group.id))
      )
      .map((group) => buildGroupCard(group, productById))
      .filter((card) => card.days == null || card.days >= 0);

    const withProgress = cards.filter(
      (card) => card.pct != null && card.pct < 100
    );

    if (withProgress.length > 0) {
      return {
        title: "Groups close to completion",
        cards: withProgress.sort((a, b) => b.pct - a.pct).slice(0, 6),
      };
    }

    return {
      title: "Open groups",
      cards: cards
        .sort(
          (a, b) =>
            (a.days ?? Number.MAX_SAFE_INTEGER) -
            (b.days ?? Number.MAX_SAFE_INTEGER)
        )
        .slice(0, 6),
    };
  }, [openGroups, data, standing.byGroupId, productById]);

  const joined = useMemo(
    () =>
      standing.memberships
        .filter(isJoinedMembership)
        .map((membership) => standing.byMembershipId.get(String(membership.id)))
        .filter(Boolean),
    [standing.memberships, standing.byMembershipId]
  );

  if (loading || standing.loading || (!data && !error)) {
    return <DashboardSkeleton />;
  }

  if (!data) {
    return <ErrorBanner message={error} onRetry={reload} />;
  }

  const stats = data.stats || {};
  const actions = data.actions || [];
  const groups = data.groups || [];
  const mine = data.my_money || {};

  const name = firstNameOf(user, "Leader");
  const hasGroups = groups.length > 0 || Number(stats.groups_led || 0) > 0;

  const tiles = [
    { label: "Groups you lead", value: stats.groups_led ?? 0, icon: Crown, tone: "brand" },
    { label: "Groups joined", value: stats.groups_joined ?? 0, icon: ShoppingBag, tone: "blue" },
    { label: "Members", value: stats.total_members ?? 0, icon: Users, tone: "purple" },
    { label: "Open", value: stats.active_groups ?? 0, icon: Activity, tone: "green" },
    {
      label: "Waiting on Admin",
      value: (stats.awaiting_review ?? 0) + (stats.awaiting_approval ?? 0),
      icon: Hourglass,
      tone: "amber",
    },
    {
      label: "Need attention",
      value: stats.needing_attention ?? 0,
      icon: AlertTriangle,
      tone: "red",
      alert: true,
    },
  ];

  return (
    <div className="space-y-6">
      <ErrorBanner
        message={error || standing.error}
        onRetry={() => {
          reload();
          standing.refresh();
        }}
      />

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-6">
          <Link
            to="/group-leader/browse"
            className={`flex h-12 items-center gap-2.5 rounded-2xl bg-white px-4 text-[15px] text-text-muted transition active:opacity-70 ${CARD}`}
          >
            <Search size={18} />
            Search products
          </Link>

          {welcomeOpen ? <LeaderWelcome name={name} /> : <HeroBanner />}

          {productsLoad.loading ? (
            <Skeleton className="h-28 w-full rounded-2xl" />
          ) : (
            <CategoryGrid categories={categories} />
          )}

          {groupCards.cards.length > 0 && (
            <section>
              <SectionHeader
                title={groupCards.title}
                to="/group-leader/browse"
              />
              <div className={openGroupsClass}>
                {groupCards.cards.map((card) => (
                  <OpenGroupCard key={card.id} card={card} />
                ))}
              </div>
            </section>
          )}

          {products.length > 0 && (
            <section>
              <SectionHeader
                title="Popular products"
                to="/group-leader/browse"
                linkLabel="Browse"
              />
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
                {products.slice(0, 8).map((product) => (
                  <PopularCard
                    key={product.id}
                    product={product}
                    stats={productStats.get(String(product.id))}
                  />
                ))}
              </div>
            </section>
          )}

          {hasGroups && (
            <section>
              <SectionHeader title="To do" />
              <RowGroup>
                {actions.length === 0 ? (
                  <TodoRow
                    icon={CheckCircle2}
                    tone="green"
                    title="You're all caught up"
                    subtitle="Nothing needs your attention right now."
                  />
                ) : (
                  actions.map((action) => (
                    <TodoRow
                      key={`${action.group_id}-${action.type}-${action.message}`}
                      to={`/group-leader/groups/${action.group_id}?tab=${
                        TAB_FOR[action.type] || "overview"
                      }`}
                      icon={AlertCircle}
                      tone="red"
                      title={action.group_name}
                      subtitle={action.message}
                    />
                  ))
                )}
              </RowGroup>
            </section>
          )}

          {hasGroups && (
            <section>
              <SectionHeader
                title="Overview"
                subtitle="Your groups at a glance"
              />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {tiles.map((tile) => (
                  <StatTile key={tile.label} {...tile} />
                ))}
              </div>
            </section>
          )}

          {joined.length > 0 && (
            <section>
              <SectionHeader
                title="My purchases"
                subtitle={`${joined.length} ${
                  joined.length === 1 ? "group" : "groups"
                }`}
                to="/group-leader/groups?tab=joined"
              />
              <div className={listClass(joined.length)}>
                {joined.slice(0, 6).map((entry) => (
                  <PurchaseCard
                    key={entry.membership.id}
                    standing={entry}
                    wide={joined.length === 1}
                    own={own}
                  />
                ))}
              </div>
            </section>
          )}

          {groups.length > 0 && (
            <section>
              <SectionHeader
                title="Group progress"
                subtitle={`${groups.length} ${
                  groups.length === 1 ? "group" : "groups"
                } you lead`}
                to="/group-leader/groups"
              />
              <div className={listClass(groups.length)}>
                {groups.slice(0, 6).map((group) => (
                  <GroupCard
                    key={group.id}
                    group={group}
                    wide={groups.length === 1}
                  />
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="mt-6 min-w-0 space-y-6 lg:mt-0">
          <QuickActions own={own} className="hidden lg:block" />

          <Card className="p-4">
            <p className="text-sm font-extrabold text-text">
              Your own purchases
            </p>
            <p className="mt-1 text-xs text-text-muted">
              Paid {money(mine.net_confirmed)} · Outstanding{" "}
              {money(mine.outstanding)}
            </p>
          </Card>

          <InstallCard />
        </aside>
      </div>
    </div>
  );
}