import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle, CalendarDays, Check, CheckCircle2, Clock, Eye, MapPin,
  RefreshCw, Search, ShoppingBag, Truck, X,
} from "lucide-react";

import orderService from "../../services/orderService";
import ProductThumb from "../../components/ui/ProductThumb";
import Skeleton, { StatCardSkeleton } from "../../components/ui/Skeleton";

const FETCH_SIZE = 20;
const PAGE_STEP = 8;
const STEPS = ["placed", "processing", "shipped", "received", "completed"];
const TABS = ["all", ...STEPS, "cancelled"];

const STYLES = `
  @keyframes mo-rise {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .mo-rise {
    animation: mo-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
    animation-delay: var(--d, 0ms);
  }
  @media (prefers-reduced-motion: reduce) {
    .mo-rise { animation: none; }
  }
`;

const statusStyles = {
  placed: "bg-blue-100 text-blue-700",
  processing: "bg-amber-100 text-amber-700",
  shipped: "bg-purple-100 text-purple-700",
  received: "bg-cyan-100 text-cyan-700",
  completed: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
};

const formatCurrency = (value) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(
    Number(value || 0)
  );

const formatDate = (value) => {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "Not set";
  return date.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const readable = (value) => String(value || "").replace(/_/g, " ");

const getProduct = (order) => ({
  name: order.group?.product?.name || order.group?.name || "Group purchase",
  image: order.group?.product?.image_url || "",
});

const getMembership = (order) => {
  const members = order.group?.members || [];
  return members.find((item) => item.status === "active") || members[0];
};

const getDelivery = (order) => getMembership(order)?.deliveries?.[0];

// Counts up to the value, matching the Contributions page.
function AnimatedNumber({ value }) {
  const current = useRef(0);
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      current.current = value;
      setDisplay(value);
      return undefined;
    }

    const from = current.current;
    const start = performance.now();
    let frame;

    const tick = (now) => {
      const progress = Math.max(0, Math.min((now - start) / 900, 1));
      current.current = from + (value - from) * (1 - Math.pow(1 - progress, 3));
      setDisplay(current.current);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return Math.round(display);
}

function StatusBadge({ status }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold capitalize ${
        statusStyles[status] || "bg-gray-100 text-gray-600"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {readable(status) || "Unknown"}
    </span>
  );
}

function StatCard({ label, value, description, icon: Icon, index }) {
  return (
    <div
      className="mo-rise group relative overflow-hidden rounded-2xl border border-primary-dark/15 bg-cream p-5 shadow-md transition duration-200 hover:-translate-y-0.5 hover:border-primary-dark hover:bg-primary-dark hover:shadow-lg hover:shadow-primary-dark/25"
      style={{ "--d": `${index * 70}ms` }}
    >
      <Icon
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-5 -right-3 h-24 w-24 text-primary opacity-[0.07] group-hover:text-white group-hover:opacity-10"
      />
      <div className="relative flex items-start justify-between gap-3">
        <h3 className="font-bold text-text group-hover:text-white">{label}</h3>
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-dark text-white group-hover:bg-white group-hover:text-primary-dark">
          <Icon size={22} />
        </span>
      </div>
      <p className="relative mt-3 text-3xl font-extrabold leading-none text-text group-hover:text-white">
        <AnimatedNumber value={value} />
      </p>
      <p className="relative mt-2 text-sm text-text-muted group-hover:text-white/75">
        {description}
      </p>
    </div>
  );
}

function InfoTile({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-white p-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blush text-primary">
        <Icon size={18} />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-text-muted">{label}</p>
        <p className="break-words text-sm font-bold capitalize text-text">
          {value || "Not specified"}
        </p>
      </div>
    </div>
  );
}

// Shows how far the supplier order has travelled.
function OrderProgress({ status }) {
  if (status === "cancelled") {
    return (
      <p className="rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700">
        This order was cancelled.
      </p>
    );
  }

  const current = STEPS.indexOf(status);

  return (
    <ol className="flex" aria-label={`Order status: ${status}`}>
      {STEPS.map((step, index) => {
        const reached = index <= current;

        return (
          <li key={step} className="relative flex-1 text-center">
            {index > 0 && (
              <span
                className={`absolute right-1/2 top-3 h-0.5 w-full ${
                  reached ? "bg-primary-dark" : "bg-line"
                }`}
              />
            )}
            <span
              className={`relative mx-auto flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                reached
                  ? "border-primary-dark bg-primary-dark text-white"
                  : "border-line bg-white"
              }`}
            >
              {reached && <Check size={13} strokeWidth={3} />}
            </span>
            <span
              className={`mt-1.5 block text-[10px] font-semibold capitalize sm:text-xs ${
                reached ? "text-primary-dark" : "text-text-muted"
              }`}
            >
              {step}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function PurchaseSummary({ membership }) {
  return (
    <div className="flex items-end justify-between gap-3 rounded-2xl bg-primary-dark p-4 text-white">
      <div>
        <p className="text-xs font-semibold text-white/75">Your purchase total</p>
        <p className="mt-1 text-2xl font-extrabold leading-none">
          {formatCurrency(membership?.amount_due)}
        </p>
      </div>
      <span className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-extrabold text-primary-dark">
        {membership?.quantity ?? 0} unit(s)
      </span>
    </div>
  );
}

function OrderCard({ order, index, onView }) {
  const product = getProduct(order);
  const delivery = getDelivery(order);

  return (
    <article
      className="mo-rise flex flex-col gap-4 rounded-2xl border border-line bg-white p-4 shadow-sm transition hover:border-primary-dark hover:shadow-lg hover:shadow-primary-dark/10 sm:p-5"
      style={{ "--d": `${Math.min(index, 6) * 70}ms` }}
    >
      <div className="flex items-start gap-3">
        <ProductThumb product={product} size="h-14 w-14" />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-lg font-extrabold text-text">
            {product.name}
          </h3>
          <p className="truncate text-xs text-text-muted">
            {order.group?.name} · {order.reference || `Order #${order.id}`}
          </p>
        </div>
        <StatusBadge status={order.status} />
      </div>

      <PurchaseSummary membership={getMembership(order)} />
      <OrderProgress status={order.status} />

      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
        <InfoTile
          icon={CalendarDays}
          label="Expected delivery"
          value={formatDate(order.expected_delivery_date)}
        />
        <InfoTile
          icon={Truck}
          label="Your delivery"
          value={readable(delivery?.status || "pending")}
        />
      </div>

      <button
        type="button"
        onClick={() => onView(order)}
        className="mt-auto inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary-dark px-5 py-3 text-sm font-bold text-white transition hover:opacity-90"
      >
        <Eye size={17} />
        View details
      </button>
    </article>
  );
}

function OrderModal({ order, onClose }) {
  const delivery = getDelivery(order);

  useEffect(() => {
    const handleKey = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const sections = [
    [
      "Delivery",
      [
        ["Status", readable(delivery?.status || "pending")],
        ["Method", readable(delivery?.method)],
        ["Expected quantity", delivery?.quantity_expected],
        ["Quantity received", delivery?.quantity_received],
        ["Quantity damaged", delivery?.quantity_damaged],
        ["Quantity missing", delivery?.quantity_missing],
        ["Pickup location", order.pickup_location],
        ["Delivery address", delivery?.delivery_address],
      ],
    ],
    [
      "Order",
      [
        ["Order date", formatDate(order.createdAt)],
        ["Expected delivery", formatDate(order.expected_delivery_date)],
        [
          "Delivery fee",
          delivery?.method === "delivery"
            ? Number(delivery.delivery_fee) > 0
              ? `${formatCurrency(delivery.delivery_fee)} (${delivery.fee_status})`
              : "Not set yet"
            : "None",
        ],
        ["Total group quantity", order.quantity_ordered],
      ],
    ],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-5"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Order details"
        className="w-full max-w-2xl animate-fade-up overflow-hidden rounded-3xl border border-line bg-cream shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-extrabold text-text">
              {getProduct(order).name}
            </h2>
            <p className="truncate text-xs text-text-muted">
              {order.reference || `Order #${order.id}`} · {order.group?.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-2 text-text-muted hover:bg-blush hover:text-primary"
          >
            <X size={20} />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-5 overflow-y-auto p-5">
          <PurchaseSummary membership={getMembership(order)} />
          <OrderProgress status={order.status} />

          {sections.map(([title, items]) => (
            <div key={title} className="rounded-2xl border border-line bg-white p-4">
              <h3 className="mb-3 font-extrabold text-text">{title}</h3>
              <dl className="grid grid-cols-2 gap-4">
                {items.map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-xs font-semibold text-text-muted">{label}</dt>
                    <dd className="mt-1 break-words text-sm font-bold capitalize text-text">
                      {value ?? "—"}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}

          {delivery?.notes && (
            <p className="whitespace-pre-line text-sm text-text">
              <strong>Delivery notes: </strong>
              {delivery.notes}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function MemberOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP);
  const [viewingOrder, setViewingOrder] = useState(null);

  const loadOrders = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError("");

    try {
      // Load every page so the totals, tabs and search cover all orders.
      let list = [];
      let page = 1;
      let totalPages = 1;

      do {
        const response = await orderService.getMyOrders({ page, limit: FETCH_SIZE });
        list = [...list, ...(response?.data?.orders || [])];
        totalPages = response?.data?.pagination?.totalPages || 1;
        page += 1;
      } while (page <= totalPages);

      setOrders(list);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to load your orders. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const closeModal = useCallback(() => setViewingOrder(null), []);

  const countFor = (status) =>
    status === "all"
      ? orders.length
      : orders.filter((order) => order.status === status).length;

  const filtered = orders.filter(
    (order) =>
      (filter === "all" || order.status === filter) &&
      [getProduct(order).name, order.group?.name, order.reference, order.pickup_location]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase())
  );

  if (loading) {
    return (
      <div className="space-y-6 lg:space-y-8">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <StatCardSkeleton key={item} />
          ))}
        </div>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 lg:space-y-8">
      <style>{STYLES}</style>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-text sm:text-3xl">My Orders</h1>
          <p className="mt-1 text-sm text-text-muted">
            Follow your group purchases from supplier to pickup.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadOrders({ silent: true })}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          <RefreshCw size={17} className={refreshing ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={19} className="shrink-0" />
          <p>{error}</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          index={0}
          label="Total Orders"
          value={orders.length}
          description="All your group orders"
          icon={ShoppingBag}
        />
        <StatCard
          index={1}
          label="In Progress"
          value={countFor("placed") + countFor("processing") + countFor("shipped")}
          description="Placed, processing and shipped"
          icon={Clock}
        />
        <StatCard
          index={2}
          label="Completed"
          value={countFor("completed")}
          description="Successfully completed orders"
          icon={CheckCircle2}
        />
      </div>

      <section className="space-y-5 rounded-2xl border border-white/50 bg-cream p-4 shadow-md sm:p-6">
        <div className="flex gap-4">
          <span className="w-1.5 shrink-0 rounded-full bg-primary" />
          <div>
            <h2 className="text-xl font-extrabold text-text">Order tracking</h2>
            <p className="text-sm text-text-muted">
              Check where each order is and what you are due to receive.
            </p>
          </div>
        </div>

        <div className="flex gap-6 overflow-x-auto border-b border-line">
          {TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setFilter(tab);
                setVisibleCount(PAGE_STEP);
              }}
              className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-semibold capitalize transition-colors ${
                filter === tab
                  ? "border-primary-dark text-primary-dark"
                  : "border-transparent text-text-muted hover:text-primary"
              }`}
            >
              {tab}
              <span className="ml-1.5 text-xs opacity-70">{countFor(tab)}</span>
            </button>
          ))}
        </div>

        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setVisibleCount(PAGE_STEP);
            }}
            aria-label="Search orders"
            placeholder="Search by product, group, reference or pickup location..."
            className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-primary"
          />
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-white px-5 py-12 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary">
              <MapPin size={26} />
            </span>
            <p className="font-bold text-text">No orders found</p>
            <p className="max-w-sm text-sm text-text-muted">
              {orders.length === 0
                ? "Orders placed for your purchasing groups will appear here."
                : "Try another tab or search term."}
            </p>
            {orders.length === 0 && (
              <Link
                to="/member/browse"
                className="mt-3 rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white hover:opacity-90"
              >
                Browse products
              </Link>
            )}
          </div>
        ) : (
          <>
            <div className="grid gap-5 lg:grid-cols-2">
              {filtered.slice(0, visibleCount).map((order, index) => (
                <OrderCard key={order.id} order={order} index={index} onView={setViewingOrder} />
              ))}
            </div>

            <div className="flex flex-col items-center justify-between gap-3 text-sm text-text-muted sm:flex-row">
              <p>
                Showing {Math.min(visibleCount, filtered.length)} of {filtered.length}
              </p>
              {visibleCount < filtered.length && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((count) => count + PAGE_STEP)}
                  className="w-full rounded-xl border border-line bg-white px-5 py-2.5 font-semibold text-text hover:bg-blush sm:w-auto"
                >
                  Show more
                </button>
              )}
            </div>
          </>
        )}
      </section>

      {viewingOrder && <OrderModal order={viewingOrder} onClose={closeModal} />}
    </div>
  );
}