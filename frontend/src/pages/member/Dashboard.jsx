// pages/member/Dashboard.jsx
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Clock,
  FileText,
  Package,
  Plus,
  Receipt,
  Search,
  Truck,
  Undo2,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import memberService from "../../services/memberService";
import useMyGroupStanding, {
  isJoinedMembership,
} from "../../hooks/useMyGroupStanding";
import ProductThumb from "../../components/ui/ProductThumb";
import Skeleton from "../../components/ui/Skeleton";
import WelcomeCard from "../../components/member/WelcomeCard";
import { PaymentBadge } from "../../components/groups/PaymentStatus";
import {
  EmptyState,
  ErrorBanner,
  IconTile,
  ListRow,
  ProductPhoto,
  ProgressBar,
  RowGroup,
  SectionHeader,
  StatusPill,
} from "../../components/member/ui";
import { markBrowseIntroSeen } from "../../utils/onboarding";
import {
  firstNameOf,
  formatDate,
  getGreeting,
  money,
  titleCase,
} from "../../utils/memberFormat";

const CLOSED_DELIVERY = ["delivered", "cancelled", "completed"];
const REJECTED_WINDOW = 14 * 24 * 60 * 60 * 1000;
const CARD = "shadow-[0_1px_2px_rgba(0,0,0,0.05)]";

const QUICK_ACTIONS = [
  { label: "Pay", icon: Plus, to: "/member/contributions" },
  { label: "Orders", icon: FileText, to: "/member/orders" },
  { label: "Deliveries", icon: Truck, to: "/member/deliveries" },
  { label: "Withdraw", icon: Undo2, to: "/member/withdrawals" },
];

const percent = (value, total) =>
  total > 0 ? Math.min(100, (value / total) * 100) : 0;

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

// Turns an open group from the API into what the cards need. It copes with
// the product being nested in the group or only known by its id.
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

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-16 w-4/5" />
      <Skeleton className="h-11 w-full rounded-xl" />
      <Skeleton className="h-32 w-full rounded-2xl" />
      <Skeleton className="h-56 w-full rounded-2xl" />
    </div>
  );
}

function ContinuePaying({ standing, more }) {
  const { membership, due, submitted, confirmed, pending } = standing;
  const group = membership.group || {};
  const product = group.product || {};
  const left = daysText(daysLeft(group.payment_deadline));

  return (
    <section>
      <Link
        to={`/member/contributions?membership_id=${membership.id}`}
        className={`block rounded-2xl bg-white p-4 transition active:scale-[0.99] ${CARD}`}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">
            <Clock size={13} />
            Continue paying
          </span>
          {left && (
            <span className="text-xs font-medium text-text-muted">{left}</span>
          )}
        </div>

        <div className="mt-3 flex items-center gap-3">
          <ProductThumb
            product={{
              name: product.name || group.name,
              image: product.image_url || "",
            }}
            size="h-14 w-14"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold text-text">
              {group.name || product.name || "Your purchase"}
            </p>
            <p className="text-[13px] text-text-muted">
              Paid {money(submitted)} of {money(due)}
            </p>
            <ProgressBar
              className="mt-2"
              confirmed={percent(confirmed, due)}
              pending={percent(pending, due)}
            />
          </div>
          <span className="flex h-10 shrink-0 items-center rounded-xl bg-primary-dark px-5 text-sm font-bold text-white">
            Pay
          </span>
        </div>
      </Link>

      {more > 0 && (
        <Link
          to="/member/contributions"
          className="mt-2 block px-1 text-sm font-semibold text-primary-dark transition-opacity active:opacity-50"
        >
          +{more} more {more === 1 ? "purchase" : "purchases"} to pay
        </Link>
      )}
    </section>
  );
}

// Shortcuts for the desktop side column.
function QuickActions({ className = "" }) {
  return (
    <nav aria-label="Quick actions" className={className}>
      <ul className="grid grid-cols-4 gap-2">
        {QUICK_ACTIONS.map(({ label, icon: Icon, to }) => (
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

function AttentionList({ items }) {
  if (items.length === 0) return null;

  return (
    <section>
      <SectionHeader title="Needs your attention" />
      <RowGroup>
        {items.map((item) => (
          <ListRow
            key={item.id}
            to={item.to}
            leading={<IconTile icon={item.icon} tone={item.tone} />}
            title={item.title}
            subtitle={item.subtitle}
          />
        ))}
      </RowGroup>
    </section>
  );
}

function PurchaseCard({ standing }) {
  const { membership, due, confirmed, pending, state } = standing;
  const group = membership.group || {};
  const product = group.product || {};

  const canViewGroup = ["active", "withdrawing"].includes(membership.status);
  const to = canViewGroup
    ? `/member/groups/${membership.group_id ?? group.id}`
    : `/member/contributions?membership_id=${membership.id}`;

  return (
    <Link
      to={to}
      className={`flex w-[17.5rem] shrink-0 snap-start flex-col rounded-2xl bg-white p-4 transition active:scale-[0.98] lg:w-auto ${CARD}`}
    >
      <div className="flex items-center gap-3">
        <ProductThumb
          product={{
            name: product.name || group.name,
            image: product.image_url || "",
          }}
          size="h-12 w-12"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold text-text">
            {product.name || group.name || "Product"}
          </p>
          <p className="truncate text-[13px] text-text-muted">
            {group.name || "Purchasing group"} · {membership.quantity || 0}{" "}
            unit(s)
          </p>
        </div>
      </div>

      <div className="mt-4">
        <ProgressBar
          confirmed={percent(confirmed, due)}
          pending={percent(pending, due)}
        />
        <div className="mt-2 flex items-center justify-between gap-2 text-xs font-semibold text-text-muted">
          <span className="truncate">
            {money(confirmed + pending)} of {money(due)}
          </span>
          <PaymentBadge state={state} />
        </div>
      </div>
    </Link>
  );
}

function OpenGroupCard({ card }) {
  const left = daysText(card.days);

  return (
    <Link
      to={card.productId != null ? `/member/products/${card.productId}` : "/member/browse"}
      className={`flex w-64 shrink-0 snap-start flex-col overflow-hidden rounded-2xl bg-white transition active:scale-[0.98] lg:w-auto ${CARD}`}
    >
      <div className="relative">
        <ProductPhoto
          src={card.image}
          alt={card.productName}
          className="aspect-[16/10] w-full rounded-none"
        />
        {card.saving > 0 && (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-green-600 px-2.5 py-1 text-[11px] font-bold text-white">
            {card.saving}% off
          </span>
        )}
        {left && (
          <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-text">
            <Clock size={11} />
            {left}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-3.5">
        <p className="truncate text-[15px] font-bold text-text">{card.name}</p>
        <p className="truncate text-xs text-text-muted">{card.productName}</p>

        <p className="mt-2 flex items-baseline gap-2">
          <span className="text-xl font-extrabold text-text">
            {money(card.bulk)}
          </span>
          {card.regular > card.bulk && (
            <span className="text-xs text-text-muted line-through">
              {money(card.regular)}
            </span>
          )}
        </p>

        {card.pct != null && (
          <div className="mt-2.5">
            <ProgressBar confirmed={card.pct} />
            <div className="mt-1.5 flex justify-between text-xs font-semibold text-text-muted">
              <span>
                {card.reserved} of {card.target} units
              </span>
              <span>{card.pct}% filled</span>
            </div>
          </div>
        )}

        <span className="mt-3 flex h-11 items-center justify-center rounded-xl bg-primary-dark text-sm font-bold text-white">
          Join group
        </span>
      </div>
    </Link>
  );
}

function PopularCard({ product, stats }) {
  const regular = Number(product.regular_price || 0);

  return (
    <Link
      to={`/member/products/${product.id}`}
      className={`flex flex-col overflow-hidden rounded-2xl bg-white transition active:scale-[0.98] ${CARD}`}
    >
      <div className="relative">
        <ProductPhoto
          src={product.image_url}
          alt={product.name}
          className="aspect-[4/3] w-full"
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

// Phones: swipe sideways. Desktop: a normal grid.
const carouselClass =
  "-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-2 lg:overflow-visible lg:px-0 xl:grid-cols-3 [&::-webkit-scrollbar]:hidden";

export default function MemberDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const {
    memberships,
    contributions,
    byMembershipId,
    byGroupId,
    loading: standingLoading,
    error: standingError,
    refresh,
  } = useMyGroupStanding();

  const [deliveries, setDeliveries] = useState([]);
  const [products, setProducts] = useState([]);
  const [openGroups, setOpenGroups] = useState([]);
  const [extraLoading, setExtraLoading] = useState(true);
  const [extraError, setExtraError] = useState("");

  const loadExtra = useCallback(async () => {
    setExtraLoading(true);
    setExtraError("");

    const [deliveryResult, productResult, groupResult] =
      await Promise.allSettled([
        memberService.getMyDeliveries(),
        memberService.getProducts({ page: 1, limit: 8 }),
        memberService.getGroups({ status: "open", page: 1, limit: 50 }),
      ]);

    if (deliveryResult.status === "fulfilled") {
      setDeliveries(deliveryResult.value?.data?.deliveries || []);
    } else {
      setExtraError(
        deliveryResult.reason?.response?.data?.message ||
          "Some of your activity could not be loaded. Please try again."
      );
    }
    if (productResult.status === "fulfilled") {
      setProducts(productResult.value?.data?.products || []);
    }
    if (groupResult.status === "fulfilled") {
      const list = groupResult.value?.data?.groups;
      setOpenGroups(Array.isArray(list) ? list : []);
    }

    setExtraLoading(false);
  }, []);

  useEffect(() => {
    loadExtra();
  }, [loadExtra]);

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

  const productOf = (groupMember, fallbackGroupId) => {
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

  const joined = useMemo(
    () =>
      memberships
        .filter(isJoinedMembership)
        .map((membership) => byMembershipId.get(String(membership.id)))
        .filter(Boolean),
    [memberships, byMembershipId]
  );

  const active = useMemo(
    () => joined.filter((standing) => standing.membership.status === "active"),
    [joined]
  );

  const totals = useMemo(
    () =>
      active.reduce(
        (sum, standing) => ({
          confirmed: sum.confirmed + standing.confirmed,
          pending: sum.pending + standing.pending,
        }),
        { confirmed: 0, pending: 0 }
      ),
    [active]
  );

  // Purchases that still need a payment, the most urgent deadline first.
  const owing = useMemo(() => {
    const deadline = (standing) => {
      const days = daysLeft(standing.membership.group?.payment_deadline);
      return days == null ? Number.MAX_SAFE_INTEGER : days;
    };

    return active
      .filter(
        (standing) =>
          standing.membership.group?.status === "open" &&
          standing.balance > 0 &&
          (standing.state === "unpaid" || standing.state === "partial")
      )
      .sort((a, b) => deadline(a) - deadline(b));
  }, [active]);

  const activeDeliveries = deliveries.filter(
    (delivery) =>
      !CLOSED_DELIVERY.includes(String(delivery.status || "").toLowerCase())
  );

  const attention = useMemo(() => {
    const list = [];

    const recentlyRejected = contributions.find(
      (item) =>
        item.type === "payment" &&
        item.status === "rejected" &&
        Date.now() -
          new Date(item.createdAt || item.payment_date || 0).getTime() <
          REJECTED_WINDOW
    );

    if (recentlyRejected) {
      list.push({
        id: "rejected",
        icon: Receipt,
        tone: "red",
        title: "A payment was rejected",
        subtitle: "See the reason and submit it again",
        to: "/member/contributions",
      });
    }

    if (activeDeliveries.some((delivery) => !delivery.method)) {
      list.push({
        id: "delivery-method",
        icon: Truck,
        tone: "blue",
        title: "Choose how to receive your order",
        subtitle: "Delivery method not selected yet",
        to: "/member/deliveries",
      });
    }

    return list;
  }, [contributions, activeDeliveries]);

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

  // Open groups the member has not joined. When the API reports how full a
  // group is, the fullest come first ("close to completion"); otherwise the
  // ones closing soonest.
  const groupCards = useMemo(() => {
    const cards = openGroups
      .filter((group) => !byGroupId.has(String(group.id)))
      .map((group) => buildGroupCard(group, productById))
      .filter((card) => card.days == null || card.days >= 0);

    const withProgress = cards.filter((card) => card.pct != null && card.pct < 100);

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
  }, [openGroups, byGroupId, productById]);

  if (standingLoading || extraLoading) return <DashboardSkeleton />;

  const error = standingError || extraError;
  const firstName = firstNameOf(user, "Member");

  const hasNoActivity =
    active.length === 0 &&
    activeDeliveries.length === 0 &&
    totals.confirmed === 0 &&
    totals.pending === 0;

  const hasHistory =
    memberships.length > 0 || contributions.length > 0 || deliveries.length > 0;

  const showWelcome = !error && hasNoActivity;

  const handleBrowse = () => {
    markBrowseIntroSeen(user);
    navigate("/member/browse");
  };

  return (
    <div className="space-y-6">
      {!showWelcome && (
        <div className="lg:hidden">
          <p className="text-sm text-text-muted">{getGreeting()},</p>
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight text-text">
            {firstName}, what will your group buy?
          </h1>
        </div>
      )}

      <ErrorBanner
        message={error}
        onRetry={() => {
          refresh();
          loadExtra();
        }}
      />

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-6">
          <Link
            to="/member/browse"
            className="flex h-12 items-center gap-2.5 rounded-2xl bg-white px-4 text-[15px] text-text-muted transition active:bg-black/5"
          >
            <Search size={18} />
            Search laptops, rice, generators…
          </Link>

          {showWelcome ? (
            <WelcomeCard name={firstName} onAction={handleBrowse} />
          ) : (
            owing.length > 0 && (
              <ContinuePaying standing={owing[0]} more={owing.length - 1} />
            )
          )}

          <AttentionList items={attention} />

          {joined.length > 0 && (
            <section>
              <SectionHeader
                title="My purchases"
                subtitle={`${joined.length} ${
                  joined.length === 1 ? "group" : "groups"
                }`}
                to="/member/groups"
              />
              <div className={carouselClass}>
                {joined.slice(0, 6).map((standing) => (
                  <PurchaseCard
                    key={standing.membership.id}
                    standing={standing}
                  />
                ))}
              </div>
            </section>
          )}

          {groupCards.cards.length > 0 && (
            <section>
              <SectionHeader title={groupCards.title} to="/member/browse" />
              <div className={carouselClass}>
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
                to="/member/browse"
                linkLabel="Browse"
              />
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
                {products.map((product) => (
                  <PopularCard
                    key={product.id}
                    product={product}
                    stats={productStats.get(String(product.id))}
                  />
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="mt-6 min-w-0 space-y-6 lg:mt-0">
          <QuickActions className="hidden lg:block" />

          {(!showWelcome || hasHistory) && (
            <section>
              <SectionHeader
                title="Recent transactions"
                to="/member/contributions"
              />
              {contributions.length === 0 ? (
                <RowGroup>
                  <EmptyState
                    icon={Receipt}
                    title="No transactions yet"
                    message="Your payments and refunds will show here."
                  />
                </RowGroup>
              ) : (
                <RowGroup>
                  {contributions.slice(0, 5).map((item) => {
                    const product = productOf(item.groupMember);
                    const isRefund = item.type === "refund";

                    return (
                      <ListRow
                        key={item.id}
                        to="/member/contributions"
                        chevron={false}
                        leading={
                          <ProductThumb product={product} size="h-11 w-11" />
                        }
                        title={product.name}
                        subtitle={`${isRefund ? "Refund" : "Payment"} · ${formatDate(
                          item.payment_date || item.createdAt
                        )}`}
                        trailing={
                          <div className="flex flex-col items-end gap-1">
                            <p
                              className={`text-[15px] font-extrabold ${
                                isRefund ? "text-green-700" : "text-text"
                              }`}
                            >
                              {isRefund ? "+" : ""}
                              {money(item.amount)}
                            </p>
                            <StatusPill status={item.status} />
                          </div>
                        }
                      />
                    );
                  })}
                </RowGroup>
              )}
            </section>
          )}

          {activeDeliveries.length > 0 && (
            <section>
              <SectionHeader title="Deliveries" to="/member/deliveries" />
              <RowGroup>
                {activeDeliveries.slice(0, 3).map((delivery) => {
                  const product = productOf(
                    delivery.groupMember || delivery.order,
                    delivery.order?.group_id
                  );

                  return (
                    <ListRow
                      key={delivery.id}
                      to="/member/deliveries"
                      leading={
                        <ProductThumb product={product} size="h-11 w-11" />
                      }
                      title={product.name}
                      subtitle={
                        delivery.method
                          ? titleCase(delivery.method)
                          : "Choose a delivery method"
                      }
                      trailing={<StatusPill status={delivery.status} />}
                    />
                  );
                })}
              </RowGroup>
            </section>
          )}

          {showWelcome && !hasHistory && (
            <div className="flex items-center gap-3 px-1">
              <IconTile icon={Package} />
              <p className="text-[13px] leading-5 text-text-muted">
                Each member buys their own product. The group simply brings
                buyers together to get a lower price.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}