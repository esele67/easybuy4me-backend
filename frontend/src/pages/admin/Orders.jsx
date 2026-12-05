import { useCallback, useEffect, useState } from "react";
import {
  Search,
  ShoppingBag,
  Clock,
  CheckCircle2,
  X,
  Eye,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Package,
  Truck,
  CalendarDays,
} from "lucide-react";

import orderService from "../../services/orderService";
import { useToast } from "../../context/ToastContext";
import Table from "../../components/ui/Table";
import ProductThumb from "../../components/ui/ProductThumb";
import useProductLookup from "../../hooks/useProductLookup";

const PAGE_SIZE = 20;

const ORDER_STATUSES = [
  "placed",
  "processing",
  "shipped",
  "received",
  "completed",
  "cancelled",
];

const NEXT_STATUSES = [
  "processing",
  "shipped",
  "received",
  "completed",
  "cancelled",
];

const formatPrice = (amount) =>
  `₦${Number(amount || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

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

const formatStatus = (status) => String(status || "").replace(/_/g, " ");

const getErrorMessage = (error) =>
  error.response?.data?.message ||
  error.message ||
  "Something went wrong. Please try again.";

const mutedCell =
  "text-text-muted transition-colors group-hover/row:text-white/80";

function StatusBadge({ status }) {
  const styles = {
    placed: "bg-blue-100 text-blue-700",
    processing: "bg-amber-100 text-amber-700",
    shipped: "bg-purple-100 text-purple-700",
    received: "bg-cyan-100 text-cyan-700",
    completed: "bg-green-100 text-green-700",
    cancelled: "bg-red-100 text-red-700",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold capitalize ${
        styles[status] || "bg-gray-100 text-gray-600"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {formatStatus(status) || "Unknown"}
    </span>
  );
}

// Same stat card as the other admin pages.
function StatCard({ label, value, description, icon: Icon }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-primary-dark/15 bg-cream p-5 shadow-md transition duration-200 hover:-translate-y-0.5 hover:border-primary-dark hover:bg-primary-dark hover:shadow-lg hover:shadow-primary-dark/25">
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
        <p className="text-3xl font-extrabold leading-none text-text transition-colors duration-200 group-hover:text-white">
          {value}
        </p>
        <p className="mt-2 text-sm text-text-muted transition-colors duration-200 group-hover:text-white/75">
          {description}
        </p>
      </div>
    </div>
  );
}

function DetailItem({ label, children }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
        {label}
      </p>
      <p className="mt-1 break-words text-sm font-semibold text-text">
        {children || "—"}
      </p>
    </div>
  );
}

export default function Orders() {
  const { showToast } = useToast();
  const getProduct = useProductLookup();

  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });

  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);

  const [viewingOrder, setViewingOrder] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const [statusModal, setStatusModal] = useState(false);
  const [newStatus, setNewStatus] = useState("");

  const productOf = (order) => getProduct(order?.group, order?.group_id);

  const loadOrders = useCallback(async () => {
    setLoading(true);

    try {
      const params = {
        page: pagination.page,
        limit: pagination.limit,
      };

      if (statusFilter !== "all") {
        params.status = statusFilter;
      }

      const response = await orderService.getOrders(params);
      const result = response?.data || {};

      setOrders(result.orders || []);
      setPagination((current) => ({
        ...current,
        ...(result.pagination || {}),
      }));
    } catch (error) {
      showToast(getErrorMessage(error), "error");
    } finally {
      setLoading(false);
    }
  }, [pagination.page, pagination.limit, statusFilter, showToast]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const filteredOrders = orders.filter((order) => {
    const group = order.group || {};
    const placedBy = order.placedBy || {};

    const searchText = [
      order.reference,
      order.supplier_name,
      order.supplier_contact,
      order.pickup_location,
      group.name,
      productOf(order).name,
      placedBy.full_name,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return searchText.includes(search.trim().toLowerCase());
  });

  const activeOrders = orders.filter((order) =>
    ["placed", "processing", "shipped"].includes(order.status)
  ).length;

  const completedOrders = orders.filter(
    (order) => order.status === "completed"
  ).length;

  const openOrderDetails = async (order) => {
    setViewingOrder(order);
    setLoadingDetails(true);

    try {
      const response = await orderService.getOrder(order.id);
      const fullOrder = response?.data?.order;

      if (fullOrder) {
        setViewingOrder(fullOrder);
      }
    } catch (error) {
      showToast(getErrorMessage(error), "error");
    } finally {
      setLoadingDetails(false);
    }
  };

  const openStatusModal = () => {
    if (!viewingOrder) return;

    setNewStatus(viewingOrder.status);
    setStatusModal(true);
  };

  const closeStatusModal = () => {
    if (updating) return;
    setStatusModal(false);
  };

  const handleStatusUpdate = async () => {
    if (!viewingOrder || !newStatus) return;

    if (newStatus === viewingOrder.status) {
      setStatusModal(false);
      return;
    }

    setUpdating(true);

    try {
      await orderService.updateOrderStatus(viewingOrder.id, newStatus);

      showToast("Order status updated successfully.", "success");

      setViewingOrder({ ...viewingOrder, status: newStatus });
      setOrders((current) =>
        current.map((order) =>
          order.id === viewingOrder.id ? { ...order, status: newStatus } : order
        )
      );

      setStatusModal(false);

      // Refresh the current list so status filters and pagination stay accurate.
      await loadOrders();
    } catch (error) {
      showToast(getErrorMessage(error), "error");
    } finally {
      setUpdating(false);
    }
  };

  const changePage = (nextPage) => {
    if (
      nextPage < 1 ||
      nextPage > pagination.totalPages ||
      nextPage === pagination.page
    ) {
      return;
    }

    setPagination((current) => ({
      ...current,
      page: nextPage,
    }));
  };

  const handleStatusFilter = (status) => {
    setStatusFilter(status);
    setPagination((current) => ({
      ...current,
      page: 1,
    }));
  };

  const firstItem =
    pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;

  const lastItem = Math.min(
    pagination.page * pagination.limit,
    pagination.total
  );

  const columns = [
    {
      key: "reference",
      label: "Order reference",
      render: (order) => (
        <div className="text-left">
          <p className="font-bold">{order.reference || `Order #${order.id}`}</p>
          <p className={`mt-0.5 text-xs ${mutedCell}`}>
            {formatDate(order.createdAt)}
          </p>
        </div>
      ),
    },
    {
      key: "group",
      label: "Product / group",
      render: (order) => {
        const product = productOf(order);

        return (
          <div className="flex items-center gap-3 text-left">
            <ProductThumb product={product} />
            <div className="min-w-0">
              <p className="max-w-xs truncate font-bold">{product.name}</p>
              <p className={`mt-0.5 max-w-xs truncate text-xs ${mutedCell}`}>
                {order.group?.name || "—"}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: "supplier",
      label: "Supplier",
      render: (order) => (
        <span className={mutedCell}>{order.supplier_name || "—"}</span>
      ),
    },
    {
      key: "cost",
      label: "Actual cost",
      render: (order) => (
        <span className="font-bold">
          {order.actual_total_cost
            ? formatPrice(order.actual_total_cost)
            : "Not recorded"}
        </span>
      ),
    },
    {
      key: "delivery",
      label: "Expected delivery",
      render: (order) => (
        <span className={mutedCell}>
          {formatDate(order.expected_delivery_date)}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (order) => <StatusBadge status={order.status} />,
    },
    {
      key: "actions",
      label: "Actions",
      headerClassName: "text-right",
      cellClassName: "text-right",
      render: (order) => (
        <button
          type="button"
          title="View order"
          aria-label="View order"
          onClick={(event) => {
            event.stopPropagation();
            openOrderDetails(order);
          }}
          className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-stone-100 group-hover/row:text-white group-hover/row:hover:bg-white/20"
        >
          <Eye size={19} />
        </button>
      ),
    },
  ];

  const emptyMessage = (
    <div className="flex flex-col items-center gap-2">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary">
        <ShoppingBag size={26} />
      </span>

      <p className="font-bold text-text">No orders found</p>

      <p className="max-w-sm text-sm text-text-muted">
        {search
          ? "Try another search term."
          : "Orders created for purchasing groups will appear here."}
      </p>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-text sm:text-3xl">
          Orders
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          Monitor supplier orders and manage their delivery progress.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Total Orders"
          value={loading ? "..." : pagination.total}
          description="Orders matching the selected filter"
          icon={ShoppingBag}
        />

        <StatCard
          label="Active on This Page"
          value={loading ? "..." : activeOrders}
          description="Placed, processing and shipped"
          icon={Clock}
        />

        <StatCard
          label="Completed on This Page"
          value={loading ? "..." : completedOrders}
          description="Successfully completed orders"
          icon={CheckCircle2}
        />
      </div>

      <section className="space-y-5 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6">
        {/* Status tabs */}
        <div className="flex gap-6 overflow-x-auto border-b border-line">
          {["all", ...ORDER_STATUSES].map((status) => {
            const selected = statusFilter === status;

            return (
              <button
                key={status}
                type="button"
                onClick={() => handleStatusFilter(status)}
                className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-semibold capitalize transition-colors ${
                  selected
                    ? "border-primary-dark text-primary-dark"
                    : "border-transparent text-text-muted hover:text-primary"
                }`}
              >
                {status === "all" ? "All orders" : formatStatus(status)}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search current page by reference, product, group or supplier..."
            className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-primary"
          />
        </div>

        <Table
          columns={columns}
          data={filteredOrders}
          loading={loading}
          emptyMessage={emptyMessage}
          onRowClick={openOrderDetails}
        />

        {!loading && orders.length > 0 && (
          <div className="flex flex-col gap-3 text-sm text-text-muted sm:flex-row sm:items-center sm:justify-between">
            <p>
              Showing {firstItem}-{lastItem} of {pagination.total}
            </p>

            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous page"
                onClick={() => changePage(pagination.page - 1)}
                disabled={pagination.page <= 1}
                className="flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-blush hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent"
              >
                <ChevronLeft size={18} />
              </button>

              <span className="px-2 font-semibold">
                Page {pagination.page} of {Math.max(pagination.totalPages, 1)}
              </span>

              <button
                type="button"
                aria-label="Next page"
                onClick={() => changePage(pagination.page + 1)}
                disabled={pagination.page >= pagination.totalPages}
                className="flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-blush hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Order details modal */}
      {viewingOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !updating) {
              setViewingOrder(null);
            }
          }}
        >
          <div className="my-auto w-full max-w-2xl animate-fade-up overflow-hidden rounded-3xl border border-line bg-cream shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <ProductThumb
                  product={productOf(viewingOrder)}
                  size="h-12 w-12"
                />
                <div className="min-w-0">
                  <h2 className="text-lg font-extrabold text-text">
                    Order details
                  </h2>
                  <p className="mt-0.5 truncate text-xs text-text-muted">
                    {viewingOrder.reference || `Order #${viewingOrder.id}`} ·{" "}
                    {productOf(viewingOrder).name}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setViewingOrder(null)}
                className="rounded-lg p-2 text-text-muted transition hover:bg-blush hover:text-primary"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="max-h-[65vh] space-y-5 overflow-y-auto p-5 sm:p-6">
              {loadingDetails && (
                <div className="flex items-center gap-2 text-sm text-text-muted">
                  <Loader2 size={16} className="animate-spin" />
                  Loading complete order details...
                </div>
              )}

              <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4">
                <div>
                  <p className="text-sm font-semibold text-text-muted">
                    Actual total cost
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-primary-dark">
                    {viewingOrder.actual_total_cost
                      ? formatPrice(viewingOrder.actual_total_cost)
                      : "Not recorded"}
                  </p>
                </div>

                <StatusBadge status={viewingOrder.status} />
              </div>

              <div className="flex items-center gap-4 rounded-2xl border border-line bg-white p-4">
                <ProductThumb
                  product={productOf(viewingOrder)}
                  size="h-16 w-16"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                    Product
                  </p>
                  <p className="mt-1 break-words text-sm font-bold text-text">
                    {productOf(viewingOrder).name}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="mb-4 flex items-center gap-2 font-extrabold text-text">
                  <Package size={18} className="text-primary" />
                  Order information
                </h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <DetailItem label="Purchasing group">
                    {viewingOrder.group?.name}
                  </DetailItem>

                  <DetailItem label="Quantity ordered">
                    {viewingOrder.quantity_ordered}
                  </DetailItem>

                  <DetailItem label="Expected total cost">
                    {viewingOrder.expected_total_cost
                      ? formatPrice(viewingOrder.expected_total_cost)
                      : "—"}
                  </DetailItem>

                  <DetailItem label="Order reference">
                    {viewingOrder.reference}
                  </DetailItem>

                  <DetailItem label="Date created">
                    {formatDate(viewingOrder.createdAt)}
                  </DetailItem>
                </div>
              </div>

              <div className="border-t border-line pt-5">
                <h3 className="mb-4 flex items-center gap-2 font-extrabold text-text">
                  <Truck size={18} className="text-primary" />
                  Supplier and delivery
                </h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <DetailItem label="Supplier name">
                    {viewingOrder.supplier_name}
                  </DetailItem>

                  <DetailItem label="Supplier contact">
                    {viewingOrder.supplier_contact}
                  </DetailItem>

                  <DetailItem label="Pickup location">
                    {viewingOrder.pickup_location}
                  </DetailItem>

                  <DetailItem label="Expected delivery date">
                    {formatDate(viewingOrder.expected_delivery_date)}
                  </DetailItem>

                  <DetailItem label="Choice deadline">
                    {viewingOrder.choice_deadline
                      ? new Date(viewingOrder.choice_deadline).toLocaleString(
                          "en-NG"
                        )
                      : "—"}
                  </DetailItem>

                  <DetailItem label="Date received">
                    {formatDate(viewingOrder.received_at)}
                  </DetailItem>
                </div>
              </div>

              <div className="border-t border-line pt-5">
                <h3 className="mb-4 flex items-center gap-2 font-extrabold text-text">
                  <CalendarDays size={18} className="text-primary" />
                  Additional information
                </h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <DetailItem label="Order placed by">
                    {viewingOrder.placedBy?.full_name}
                  </DetailItem>

                  <DetailItem label="Placed by email">
                    {viewingOrder.placedBy?.email}
                  </DetailItem>

                  <DetailItem label="Reconciliation date">
                    {formatDate(viewingOrder.reconciled_at)}
                  </DetailItem>
                </div>

                <div className="mt-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                    Order notes
                  </p>
                  <p className="mt-1 whitespace-pre-line text-sm text-text">
                    {viewingOrder.notes || "No additional notes."}
                  </p>
                </div>

                {viewingOrder.reconciliation_note && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                      Reconciliation note
                    </p>
                    <p className="mt-1 whitespace-pre-line text-sm text-text">
                      {viewingOrder.reconciliation_note}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-line px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                onClick={() => setViewingOrder(null)}
                disabled={updating}
                className="rounded-xl border border-line px-5 py-3 text-sm font-semibold text-text transition hover:bg-white disabled:opacity-50"
              >
                Close
              </button>

              {!["completed", "cancelled"].includes(viewingOrder.status) && (
                <button
                  type="button"
                  onClick={openStatusModal}
                  disabled={loadingDetails || updating}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Update order status
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Update status modal */}
      {statusModal && viewingOrder && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeStatusModal();
          }}
        >
          <div className="w-full max-w-md animate-fade-up rounded-3xl border border-line bg-cream shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h2 className="font-extrabold text-text">
                  Update order status
                </h2>
                <p className="mt-1 text-xs text-text-muted">
                  Select the new status for this order.
                </p>
              </div>

              <button
                type="button"
                onClick={closeStatusModal}
                disabled={updating}
                className="rounded-lg p-2 text-text-muted transition hover:bg-blush hover:text-primary disabled:opacity-50"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="flex items-center gap-4 rounded-xl border border-line bg-white p-4">
                <ProductThumb
                  product={productOf(viewingOrder)}
                  size="h-16 w-16"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-text">
                    {viewingOrder.reference || `Order #${viewingOrder.id}`}
                  </p>
                  <p className="truncate text-xs text-text-muted">
                    {productOf(viewingOrder).name}
                  </p>
                  <div className="mt-2">
                    <StatusBadge status={viewingOrder.status} />
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-text">
                  New status
                </label>

                <select
                  value={newStatus}
                  onChange={(event) => setNewStatus(event.target.value)}
                  className="w-full rounded-xl border border-line bg-white px-4 py-3 text-sm capitalize outline-none focus:border-primary"
                >
                  {NEXT_STATUSES.map((status) => (
                    <option key={status} value={status} className="capitalize">
                      {formatStatus(status)}
                    </option>
                  ))}
                </select>
              </div>

              {newStatus === "cancelled" && (
                <p className="rounded-xl border border-primary-dark/20 bg-blush p-3 text-sm font-semibold text-primary-dark">
                  You are about to cancel this order. Make sure this is the
                  correct action before proceeding.
                </p>
              )}

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeStatusModal}
                  disabled={updating}
                  className="rounded-xl border border-line px-5 py-3 text-sm font-semibold text-text transition hover:bg-white disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleStatusUpdate}
                  disabled={updating || newStatus === viewingOrder.status}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {updating && <Loader2 size={17} className="animate-spin" />}
                  {updating ? "Updating..." : "Save status"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}