import { useCallback, useEffect, useState } from "react";
import { Eye, MapPin, RefreshCw, Search } from "lucide-react";

import orderService from "../../services/orderService";
import memberService from "../../services/memberService";
import DeliveryFeePanel from "../../components/member/DeliveryFeePanel";
import Modal from "../../components/ui/Modal";
import ProductThumb from "../../components/ui/ProductThumb";
import Skeleton from "../../components/ui/Skeleton";
import StepTracker from "../../components/member/StepTracker";
import {
  Card,
  EmptyState,
  ErrorBanner,
  PageHeading,
  Pill,
} from "../../components/member/ui";
import {
  Chip,
  ChipRow,
  primaryButtonClass,
  secondaryButtonClass,
} from "../../components/member/controls";
import { formatDate, money, titleCase } from "../../utils/memberFormat";

const FETCH_SIZE = 20;
const PAGE_STEP = 8;
const STEPS = ["placed", "processing", "shipped", "received", "completed"];
const TABS = ["all", ...STEPS, "cancelled"];

const TONES = {
  placed: "blue",
  processing: "amber",
  shipped: "purple",
  received: "blue",
  completed: "green",
  cancelled: "red",
};

const getProduct = (order) => ({
  name: order.group?.product?.name || order.group?.name || "Group purchase",
  image: order.group?.product?.image_url || "",
});

const getMembership = (order) => {
  const members = order.group?.members || [];
  return members.find((item) => item.status === "active") || members[0];
};

const getDelivery = (order) => getMembership(order)?.deliveries?.[0];

function OrderProgress({ status }) {
  if (status === "cancelled") {
    return (
      <p className="rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700">
        This order was cancelled.
      </p>
    );
  }

  return (
    <StepTracker
      steps={STEPS}
      current={STEPS.indexOf(status)}
      label={`Order status: ${status}`}
    />
  );
}

function PurchaseSummary({ membership }) {
  return (
    <div className="flex items-end justify-between gap-3 rounded-2xl bg-primary-dark p-4 text-white">
      <div>
        <p className="text-xs font-semibold text-white/75">
          Your purchase total
        </p>
        <p className="mt-1 text-2xl font-extrabold leading-none">
          {money(membership?.amount_due)}
        </p>
      </div>
      <span className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-extrabold text-primary-dark">
        {membership?.quantity ?? 0} unit(s)
      </span>
    </div>
  );
}

function OrderCard({ order, fee, onView, onChanged }) {
  const product = getProduct(order);
  const delivery = getDelivery(order);

  return (
    <Card className="space-y-4 p-4">
      <div className="flex items-start gap-3">
        <ProductThumb product={product} size="h-12 w-12" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-extrabold text-text">
            {product.name}
          </p>
          <p className="truncate text-xs text-text-muted">
            {order.group?.name} · {order.reference || `Order #${order.id}`}
          </p>
        </div>
        <Pill tone={TONES[order.status] || "gray"}>
          {titleCase(order.status) || "Unknown"}
        </Pill>
      </div>

      <OrderProgress status={order.status} />

      <dl className="grid grid-cols-2 gap-3 rounded-xl bg-cream p-3 text-xs">
        <div>
          <dt className="text-text-muted">Your total</dt>
          <dd className="break-words text-sm font-extrabold text-text">
            {money(getMembership(order)?.amount_due)}
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">Your delivery</dt>
          <dd className="text-sm font-extrabold capitalize text-text">
            {titleCase(delivery?.status || "pending")}
          </dd>
        </div>
      </dl>

      {fee && <DeliveryFeePanel item={fee} onChanged={onChanged} />}

      <button
        type="button"
        onClick={() => onView(order)}
        className={`w-full ${secondaryButtonClass}`}
      >
        <Eye size={17} />
        View details
      </button>
    </Card>
  );
}

function OrderSheet({ order, fee, onClose, onChanged }) {
  const delivery = getDelivery(order);

  const sections = [
    [
      "Delivery",
      [
        ["Status", titleCase(delivery?.status || "pending")],
        ["Method", titleCase(delivery?.method)],
        ["Expected quantity", delivery?.quantity_expected],
        ["Quantity received", delivery?.quantity_received],
        ["Quantity damaged", delivery?.quantity_damaged],
        ["Quantity missing", delivery?.quantity_missing],
        ["Pickup location", fee?.pickup_address || order.pickup_location],
        ["Delivery address", delivery?.delivery_address],
      ],
    ],
    [
      "Order",
      [
        ["Order date", formatDate(order.createdAt, "Not set")],
        ["Expected delivery", formatDate(order.expected_delivery_date, "Not set")],
        [
          "Delivery fee",
          Number(delivery?.delivery_fee) > 0
            ? money(delivery.delivery_fee)
            : delivery?.method === "delivery"
              ? "Not set yet"
              : "None",
        ],
        ["Total group quantity", order.quantity_ordered],
      ],
    ],
  ];

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={getProduct(order).name}
      description={`${order.reference || `Order #${order.id}`} · ${order.group?.name}`}
      size="lg"
    >
      <div className="space-y-5">
        <PurchaseSummary membership={getMembership(order)} />
        <OrderProgress status={order.status} />

        {fee && <DeliveryFeePanel item={fee} onChanged={onChanged} />}

        {sections.map(([title, items]) => (
          <section
            key={title}
            className="rounded-2xl border border-line bg-cream p-4"
          >
            <h3 className="mb-3 font-extrabold text-text">{title}</h3>
            <dl className="grid grid-cols-2 gap-4">
              {items.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-xs font-semibold text-text-muted">
                    {label}
                  </dt>
                  <dd className="mt-1 break-words text-sm font-bold text-text">
                    {value ?? "—"}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}

        {delivery?.notes && (
          <p className="whitespace-pre-line text-sm text-text">
            <strong>Delivery notes: </strong>
            {delivery.notes}
          </p>
        )}
      </div>
    </Modal>
  );
}

export default function MyOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP);
  const [viewingOrder, setViewingOrder] = useState(null);
  // Delivery fee details for each order, keyed by order id.
  const [fees, setFees] = useState({});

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
        const response = await orderService.getMyOrders({
          page,
          limit: FETCH_SIZE,
        });
        list = [...list, ...(response?.data?.orders || [])];
        totalPages = response?.data?.pagination?.totalPages || 1;
        page += 1;
      } while (page <= totalPages);

      setOrders(list);

      const mine = await memberService.getMyDeliveries();
      setFees(
        Object.fromEntries(
          (mine?.data?.deliveries || []).map((item) => [item.order.id, item])
        )
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load your orders. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const closeSheet = useCallback(() => setViewingOrder(null), []);
  const refresh = useCallback(() => loadOrders({ silent: true }), [loadOrders]);

  const countFor = (status) =>
    status === "all"
      ? orders.length
      : orders.filter((order) => order.status === status).length;

  const filtered = orders.filter(
    (order) =>
      (filter === "all" || order.status === filter) &&
      [
        getProduct(order).name,
        order.group?.name,
        order.reference,
        order.pickup_location,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase())
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-12 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl">
      <PageHeading
        title="My orders"
        subtitle="Follow your group purchases from supplier to pickup."
        action={
          <button
            type="button"
            onClick={() => loadOrders({ silent: true })}
            disabled={refreshing}
            className={primaryButtonClass}
          >
            <RefreshCw size={17} className={refreshing ? "animate-spin" : ""} />
            Refresh
          </button>
        }
      />

      <div className="space-y-5">
        <ErrorBanner message={error} onRetry={() => loadOrders()} />

        <div className="flex items-center gap-3">
          <Card className="min-w-0 flex-1 p-4">
            <dl className="grid grid-cols-3 divide-x divide-line text-center">
              <div className="px-1">
                <dd className="text-2xl font-extrabold text-text">
                  {orders.length}
                </dd>
                <dt className="text-[11px] font-semibold text-text-muted">
                  Orders
                </dt>
              </div>
              <div className="px-1">
                <dd className="text-2xl font-extrabold text-text">
                  {countFor("placed") +
                    countFor("processing") +
                    countFor("shipped")}
                </dd>
                <dt className="text-[11px] font-semibold text-text-muted">
                  In progress
                </dt>
              </div>
              <div className="px-1">
                <dd className="text-2xl font-extrabold text-text">
                  {countFor("completed")}
                </dd>
                <dt className="text-[11px] font-semibold text-text-muted">
                  Completed
                </dt>
              </div>
            </dl>
          </Card>
          <button
            type="button"
            onClick={() => loadOrders({ silent: true })}
            aria-label="Refresh"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-text-muted shadow-sm transition active:scale-95 lg:hidden"
          >
            <RefreshCw size={17} className={refreshing ? "animate-spin" : ""} />
          </button>
        </div>

        <div className="relative">
          <Search
            size={18}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-text-muted"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setVisibleCount(PAGE_STEP);
            }}
            aria-label="Search orders"
            placeholder="Search by product, group or reference"
            className="h-12 w-full rounded-2xl border border-line bg-white pl-11 pr-4 text-base outline-none transition focus:border-primary-dark focus:ring-4 focus:ring-primary/10"
          />
        </div>

        <ChipRow label="Filter orders">
          {TABS.map((tab) => (
            <Chip
              key={tab}
              active={filter === tab}
              count={countFor(tab)}
              onClick={() => {
                setFilter(tab);
                setVisibleCount(PAGE_STEP);
              }}
            >
              {titleCase(tab)}
            </Chip>
          ))}
        </ChipRow>

        {filtered.length === 0 ? (
          <EmptyState
            icon={MapPin}
            title="No orders found"
            message={
              orders.length === 0
                ? "Orders placed for your purchasing groups will appear here."
                : "Try another tab or search term."
            }
            action={
              orders.length === 0
                ? { label: "Browse products", to: "/member/browse" }
                : undefined
            }
          />
        ) : (
          <>
            <div className="grid gap-4 lg:grid-cols-2">
              {filtered.slice(0, visibleCount).map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  fee={fees[order.id]}
                  onChanged={refresh}
                  onView={setViewingOrder}
                />
              ))}
            </div>

            <div className="flex flex-col items-center gap-3">
              <p className="text-xs text-text-muted">
                Showing {Math.min(visibleCount, filtered.length)} of{" "}
                {filtered.length}
              </p>
              {visibleCount < filtered.length && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((count) => count + PAGE_STEP)}
                  className={`${secondaryButtonClass} w-full sm:w-auto`}
                >
                  Show more
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {viewingOrder && (
        <OrderSheet
          order={viewingOrder}
          fee={fees[viewingOrder.id]}
          onChanged={refresh}
          onClose={closeSheet}
        />
      )}
    </div>
  );
}
