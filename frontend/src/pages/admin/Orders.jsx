import { useCallback, useEffect, useState } from "react";
import {
  Search, ShoppingBag, Clock, CheckCircle2, X, Eye, ChevronLeft, ChevronRight, Loader2,
  Package, Truck, CalendarDays, MapPin,
} from "lucide-react";

import orderService from "../../services/orderService";
import adminOpsService from "../../services/adminOpsService";
import reviewService from "../../services/reviewService";
import { useToast } from "../../context/ToastContext";
import Table from "../../components/ui/Table";
import PersonCell from "../../components/common/PersonCell";
import ProductThumb from "../../components/ui/ProductThumb";
import useProductLookup from "../../hooks/useProductLookup";
import { deliveryLabel } from "../../components/member/DeliveryFeePanel";

const PAGE_SIZE = 20;
const ORDER_STATUSES = ["placed", "processing", "shipped", "received", "completed", "cancelled"];
const NEXT = { placed: "processing", processing: "shipped", shipped: "received", received: "completed" };
const STYLES = {
  placed: "bg-blue-100 text-blue-700",
  processing: "bg-amber-100 text-amber-700",
  shipped: "bg-purple-100 text-purple-700",
  received: "bg-cyan-100 text-cyan-700",
  completed: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
};

const mutedCell = "text-text-muted transition-colors group-hover/row:text-white/80";
const inputClass = "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary";
const primaryButton = "inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButton = "rounded-xl border border-line px-5 py-3 text-sm font-semibold text-text transition hover:bg-white disabled:opacity-50";

const formatPrice = (amount) =>
  `₦${Number(amount || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })
    : "—";
};
// "received" means the goods have reached EasyBuy4Me, not the customer.
const STATUS_NAMES = { received: "goods arrived" };
const formatStatus = (status) => STATUS_NAMES[status] || String(status || "").replace(/_/g, " ");
// How often the open page picks up orders that customers have completed.
const REFRESH_MS = 30000;
const getErrorMessage = (error) =>
  error?.response?.data?.message || error?.message || "Something went wrong. Please try again.";

const deliveryOf = (order) => order.deliveries?.[0];
const memberOf = (order) =>
  order.group_member_id
    ? deliveryOf(order)?.groupMember?.full_name || order.placedBy?.full_name || "Member"
    : "Old group order";

// A member added by hand has no account, so they keep their initials.
const photoOf = (order) => {
  const member = deliveryOf(order)?.groupMember;
  return member ? member.user?.profile_picture_url : order.placedBy?.profile_picture_url;
};

function StatusBadge({ status }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold capitalize ${STYLES[status] || "bg-gray-100 text-gray-600"}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {formatStatus(status) || "Unknown"}
    </span>
  );
}

// Same stat card as the other admin pages.
function StatCard({ label, value, description, icon: Icon }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-primary-dark/15 bg-cream p-5 shadow-md transition duration-200 hover:-translate-y-0.5 hover:border-primary-dark hover:bg-primary-dark hover:shadow-lg hover:shadow-primary-dark/25">
      <Icon aria-hidden="true" strokeWidth={2.2} className="pointer-events-none absolute -bottom-5 -right-3 h-24 w-24 text-primary opacity-[0.07] transition duration-200 group-hover:text-white group-hover:opacity-10" />
      <div className="relative flex items-start justify-between gap-3">
        <h3 className="text-base font-bold text-text transition-colors duration-200 group-hover:text-white">{label}</h3>
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-dark text-white shadow-sm transition-colors duration-200 group-hover:bg-white group-hover:text-primary-dark">
          <Icon size={22} />
        </span>
      </div>
      <div className="relative mt-3">
        <p className="text-3xl font-extrabold leading-none text-text transition-colors duration-200 group-hover:text-white">{value}</p>
        <p className="mt-2 text-sm text-text-muted transition-colors duration-200 group-hover:text-white/75">{description}</p>
      </div>
    </div>
  );
}

function DetailItem({ label, children }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-text">{children || "—"}</p>
    </div>
  );
}

function PickupLocation({ run }) {
  const [value, setValue] = useState("");

  useEffect(() => {
    reviewService.getPickupLocation().then((response) => setValue(response.data?.pickup_location || "")).catch(() => {});
  }, []);

  return (
    <form className="flex flex-col gap-3 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:flex-row sm:items-center sm:p-5"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => reviewService.setPickupLocation(value), "Pickup location saved.");
      }}>
      <span className="flex items-center gap-2 text-sm font-extrabold text-text"><MapPin size={18} className="text-primary" /> Pickup location</span>
      <input required minLength={3} maxLength={300} value={value} onChange={(e) => setValue(e.target.value)} aria-label="Pickup location" className={inputClass} />
      <button type="submit" className={`${primaryButton} shrink-0`}>Save</button>
    </form>
  );
}

export default function Orders() {
  const { showToast } = useToast();
  const getProduct = useProductLookup();

  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);

  const [viewing, setViewing] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [action, setAction] = useState(null);
  const [cancelType, setCancelType] = useState("temporary");
  const [reason, setReason] = useState("");
  const [date, setDate] = useState("");
  const [reference, setReference] = useState("");

  const productOf = (order) => getProduct(order?.group, order?.group_id);

  const loadOrders = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const params = { page: pagination.page, limit: pagination.limit };
      if (statusFilter !== "all") params.status = statusFilter;
      const result = (await orderService.getOrders(params))?.data || {};
      setOrders(result.orders || []);
      setPagination((current) => ({ ...current, ...(result.pagination || {}) }));
    } catch (error) {
      if (!silent) showToast(getErrorMessage(error), "error");
    } finally {
      setLoading(false);
    }
  }, [pagination.page, pagination.limit, statusFilter, showToast]);

  useEffect(() => {
    loadOrders();

    const refresh = () => loadOrders({ silent: true });
    const timer = setInterval(refresh, REFRESH_MS);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [loadOrders]);

  const filtered = orders.filter((order) =>
    [order.reference, memberOf(order), order.group?.name, productOf(order).name]
      .filter(Boolean).join(" ").toLowerCase().includes(search.trim().toLowerCase())
  );
  const active = orders.filter((order) => ["placed", "processing", "shipped"].includes(order.status)).length;
  const completed = orders.filter((order) => order.status === "completed").length;

  const openDetails = async (order) => {
    setViewing(order);
    setLoadingDetails(true);
    try {
      const full = (await orderService.getOrder(order.id))?.data?.order;
      // The single-order reply has no deliveries, so keep the ones already loaded.
      if (full) setViewing((current) => ({ ...current, ...full }));
    } catch (error) {
      showToast(getErrorMessage(error), "error");
    } finally {
      setLoadingDetails(false);
    }
  };

  const openAction = (type) => {
    setReason("");
    setCancelType("temporary");
    setDate(viewing.expected_delivery_date || "");
    setAction(type);
  };

  // Every change goes through here, then the list and the open order refresh.
  const run = async (call, success, closeAll = false) => {
    setUpdating(true);
    try {
      const response = await call();
      showToast(response?.message || success, "success");
      setAction(null);
      if (closeAll) setViewing(null);
      await loadOrders();
      if (!closeAll && viewing) await openDetails(viewing);
    } catch (error) {
      showToast(getErrorMessage(error), "error");
    } finally {
      setUpdating(false);
    }
  };

  const changePage = (next) => {
    if (next < 1 || next > pagination.totalPages || next === pagination.page) return;
    setPagination((current) => ({ ...current, page: next }));
  };

  const firstItem = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const lastItem = Math.min(pagination.page * pagination.limit, pagination.total);

  const columns = [
    { key: "member", label: "Member", render: (order) => (
      order.group_member_id ? (
        <PersonCell
          person={{ full_name: memberOf(order), profile_picture_url: photoOf(order) }}
          subtitle={`${order.reference || `Order #${order.id}`} · ${formatDate(order.createdAt)}`}
          details={[
            ["Phone", deliveryOf(order)?.groupMember?.phone],
            ["Group", order.group?.name],
            ["Order", order.reference || `#${order.id}`],
            ["Placed by", order.placedBy?.full_name],
          ]}
        />
      ) : (
        <div className="text-left">
          <p className="font-bold">{memberOf(order)}</p>
          <p className={`mt-0.5 text-xs ${mutedCell}`}>{order.reference || `Order #${order.id}`} · {formatDate(order.createdAt)}</p>
        </div>
      )
    ) },
    { key: "group", label: "Product / group", render: (order) => (
      <div className="flex items-center gap-3 text-left">
        <ProductThumb product={productOf(order)} />
        <div className="min-w-0">
          <p className="max-w-xs truncate font-bold">{productOf(order).name}</p>
          <p className={`mt-0.5 max-w-xs truncate text-xs ${mutedCell}`}>{order.group?.name || "—"}</p>
        </div>
      </div>
    ) },
    { key: "method", label: "Fulfilment", render: (order) => <span className={`capitalize ${mutedCell}`}>{deliveryOf(order)?.method || "—"}</span> },
    { key: "value", label: "Order value", render: (order) => <span className="font-bold">{formatPrice(order.expected_total_cost)}</span> },
    { key: "delivery", label: "Expected delivery", render: (order) => <span className={mutedCell}>{formatDate(order.expected_delivery_date)}</span> },
    { key: "status", label: "Status", render: (order) => <StatusBadge status={order.status} /> },
    { key: "actions", label: "Actions", headerClassName: "text-right", cellClassName: "text-right", render: (order) => (
      <button type="button" title="View order" aria-label="View order" onClick={(e) => { e.stopPropagation(); openDetails(order); }}
        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-stone-100 group-hover/row:text-white group-hover/row:hover:bg-white/20">
        <Eye size={19} />
      </button>
    ) },
  ];

  const delivery = viewing && deliveryOf(viewing);
  const isOpen = viewing && viewing.group_member_id && !["completed", "cancelled"].includes(viewing.status);
  const feeDue = viewing && Number(viewing.fee_refund_amount) > 0 && !viewing.fee_refunded_at;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-text sm:text-3xl">Orders</h1>
        <p className="mt-1 text-sm text-text-muted">Manage each member's order, from placing to collection or delivery.</p>
      </div>

      <PickupLocation run={run} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label="Total Orders" value={loading ? "..." : pagination.total} description="Orders matching the selected filter" icon={ShoppingBag} />
        <StatCard label="Active on This Page" value={loading ? "..." : active} description="Placed, processing and shipped" icon={Clock} />
        <StatCard label="Completed on This Page" value={loading ? "..." : completed} description="Successfully completed orders" icon={CheckCircle2} />
      </div>

      <section className="space-y-5 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6">
        <div className="flex gap-6 overflow-x-auto border-b border-line">
          {["all", ...ORDER_STATUSES].map((status) => (
            <button key={status} type="button" onClick={() => { setStatusFilter(status); setPagination((c) => ({ ...c, page: 1 })); }}
              className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-semibold capitalize transition-colors ${statusFilter === status ? "border-primary-dark text-primary-dark" : "border-transparent text-text-muted hover:text-primary"}`}>
              {status === "all" ? "All orders" : formatStatus(status)}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Search current page by member, reference, product or group..."
            className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-primary" />
        </div>

        <Table columns={columns} data={filtered} loading={loading} onRowClick={openDetails}
          emptyMessage={
            <div className="flex flex-col items-center gap-2">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary"><ShoppingBag size={26} /></span>
              <p className="font-bold text-text">No orders found</p>
              <p className="max-w-sm text-sm text-text-muted">{search ? "Try another search term." : "Member orders will appear here."}</p>
            </div>
          } />

        {!loading && orders.length > 0 && (
          <div className="flex flex-col gap-3 text-sm text-text-muted sm:flex-row sm:items-center sm:justify-between">
            <p>Showing {firstItem}-{lastItem} of {pagination.total}</p>
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Previous page" onClick={() => changePage(pagination.page - 1)} disabled={pagination.page <= 1}
                className="flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-blush hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent"><ChevronLeft size={18} /></button>
              <span className="px-2 font-semibold">Page {pagination.page} of {Math.max(pagination.totalPages, 1)}</span>
              <button type="button" aria-label="Next page" onClick={() => changePage(pagination.page + 1)} disabled={pagination.page >= pagination.totalPages}
                className="flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-blush hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent"><ChevronRight size={18} /></button>
            </div>
          </div>
        )}
      </section>

      {viewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-5"
          onMouseDown={(e) => e.target === e.currentTarget && !updating && setViewing(null)}>
          <div role="dialog" aria-modal="true" className="my-auto w-full max-w-2xl animate-fade-up overflow-hidden rounded-3xl border border-line bg-cream shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <ProductThumb product={productOf(viewing)} size="h-12 w-12" />
                <div className="min-w-0">
                  <h2 className="text-lg font-extrabold text-text">Order details</h2>
                  <p className="mt-0.5 truncate text-xs text-text-muted">{viewing.reference || `Order #${viewing.id}`} · {productOf(viewing).name}</p>
                </div>
              </div>
              <button type="button" onClick={() => setViewing(null)} aria-label="Close" className="rounded-lg p-2 text-text-muted hover:bg-blush hover:text-primary"><X size={20} /></button>
            </div>

            <div className="max-h-[65vh] space-y-5 overflow-y-auto p-5 sm:p-6">
              {loadingDetails && <div className="flex items-center gap-2 text-sm text-text-muted"><Loader2 size={16} className="animate-spin" /> Loading complete order details...</div>}

              <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4">
                <div>
                  <p className="text-sm font-semibold text-text-muted">Order value</p>
                  <p className="mt-1 text-2xl font-extrabold text-primary-dark">{formatPrice(viewing.expected_total_cost)}</p>
                </div>
                <StatusBadge status={viewing.status} />
              </div>

              <div>
                <h3 className="mb-4 flex items-center gap-2 font-extrabold text-text"><Package size={18} className="text-primary" /> Order information</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <DetailItem label="Member">{memberOf(viewing)}</DetailItem>
                  <DetailItem label="Purchasing group">{viewing.group?.name}</DetailItem>
                  <DetailItem label="Quantity">{viewing.quantity_ordered}</DetailItem>
                  <DetailItem label="Order reference">{viewing.reference}</DetailItem>
                  <DetailItem label="Date created">{formatDate(viewing.createdAt)}</DetailItem>
                  <DetailItem label="Placed by">{viewing.placedBy?.full_name}</DetailItem>
                </div>
              </div>

              <div className="border-t border-line pt-5">
                <h3 className="mb-4 flex items-center gap-2 font-extrabold text-text"><Truck size={18} className="text-primary" /> Fulfilment</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <DetailItem label="Method"><span className="capitalize">{delivery?.method}</span></DetailItem>
                  <DetailItem label={delivery?.method === "delivery" ? "Delivery address" : "Pickup location"}>
                    {delivery?.method === "delivery" ? delivery.delivery_address : viewing.pickup_location}
                  </DetailItem>
                  <DetailItem label="Phone">{delivery?.recipient_phone || delivery?.groupMember?.phone}</DetailItem>
                  <DetailItem label="Delivery status">{delivery ? deliveryLabel(delivery) : null}</DetailItem>
                  <DetailItem label="Delivery fee">{delivery ? `${formatPrice(delivery.delivery_fee)} (${delivery.fee_status})` : null}</DetailItem>
                  <DetailItem label="Expected delivery date">{formatDate(viewing.expected_delivery_date)}</DetailItem>
                </div>
              </div>

              {(viewing.cancel_reason || !viewing.group_member_id) && (
                <div className="border-t border-line pt-5">
                  <h3 className="mb-4 flex items-center gap-2 font-extrabold text-text"><CalendarDays size={18} className="text-primary" /> Additional information</h3>
                  {viewing.cancel_reason && <DetailItem label={`${viewing.cancellation_type || ""} cancellation`}>{viewing.cancel_reason}</DetailItem>}
                  {!viewing.group_member_id && <p className="text-sm text-text-muted">Old group orders are read-only history.</p>}
                </div>
              )}

              {feeDue && (
                <div className="space-y-3 rounded-2xl bg-blush p-4">
                  <p className="text-sm font-bold text-primary-dark">Delivery fee to pay back: {formatPrice(viewing.fee_refund_amount)}</p>
                  <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={80} placeholder="Payment reference (optional)" className={inputClass} />
                  <button type="button" disabled={updating} className={primaryButton}
                    onClick={() => run(() => adminOpsService.refundFee(viewing.id, reference.trim() || null), "Fee refund recorded.")}>
                    Mark fee as refunded
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-line px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button type="button" onClick={() => setViewing(null)} disabled={updating} className={secondaryButton}>Close</button>
              {isOpen && (
                <>
                  <button type="button" onClick={() => openAction("reschedule")} disabled={loadingDetails || updating} className={secondaryButton}>Reschedule</button>
                  <button type="button" onClick={() => openAction("cancel")} disabled={loadingDetails || updating} className={secondaryButton}>Cancel order</button>
                  {NEXT[viewing.status] && (
                    <button type="button" onClick={() => openAction("status")} disabled={loadingDetails || updating} className={primaryButton}>Update order status</button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {action && viewing && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-3 sm:p-5"
          onMouseDown={(e) => e.target === e.currentTarget && !updating && setAction(null)}>
          <div className="w-full max-w-md animate-fade-up rounded-3xl border border-line bg-cream shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="font-extrabold text-text">
                {action === "status" ? "Update order status" : action === "cancel" ? "Cancel order" : "Reschedule order"}
              </h2>
              <button type="button" onClick={() => setAction(null)} disabled={updating} aria-label="Close" className="rounded-lg p-2 text-text-muted hover:bg-blush disabled:opacity-50"><X size={20} /></button>
            </div>

            <form className="space-y-4 p-5" onSubmit={(event) => {
              event.preventDefault();
              if (action === "status") run(() => orderService.updateOrderStatus(viewing.id, NEXT[viewing.status]), "Order status updated successfully.");
              if (action === "cancel") run(() => adminOpsService.cancelOrder(viewing.id, { type: cancelType, reason }), "Order cancelled.", true);
              if (action === "reschedule") run(() => adminOpsService.rescheduleOrder(viewing.id, date), "Date updated.");
            }}>
              {action === "status" && (
                <p className="rounded-xl border border-line bg-white p-4 text-sm text-text">
                  Move this order from <strong className="capitalize">{formatStatus(viewing.status)}</strong> to <strong className="capitalize">{formatStatus(NEXT[viewing.status])}</strong>?
                </p>
              )}
              {action === "cancel" && (
                <>
                  <select value={cancelType} onChange={(e) => setCancelType(e.target.value)} aria-label="Cancellation type" className={inputClass}>
                    <option value="temporary">Temporary: the member can order again</option>
                    <option value="permanent">Permanent: refund the member and remove them</option>
                  </select>
                  <textarea required minLength={5} maxLength={400} value={reason} onChange={(e) => setReason(e.target.value)} rows={3}
                    placeholder="Reason (the member sees this)" className={`${inputClass} resize-none`} />
                  {cancelType === "permanent" && (
                    <p className="rounded-xl border border-primary-dark/20 bg-blush p-3 text-sm font-semibold text-primary-dark">
                      The member is removed from the group and their refund appears on the Withdrawals page under Refunds.
                    </p>
                  )}
                </>
              )}
              {action === "reschedule" && (
                <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="New expected date" className={inputClass} />
              )}
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => setAction(null)} disabled={updating} className={secondaryButton}>Back</button>
                <button type="submit" disabled={updating} className={primaryButton}>
                  {updating && <Loader2 size={17} className="animate-spin" />}
                  {updating ? "Saving..." : "Confirm"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
