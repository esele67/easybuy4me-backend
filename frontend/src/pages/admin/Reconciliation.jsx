import { useCallback, useEffect, useRef, useState } from "react";
import {
  Search,
  RefreshCw,
  FileCheck,
  History,
  Wallet,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  X,
  Eye,
  ShoppingBag,
  PackageCheck,
  Banknote,
} from "lucide-react";

import orderService from "../../services/orderService";
import reconciliationService from "../../services/reconciliationService";
import { useToast } from "../../context/ToastContext";
import Table from "../../components/ui/Table";
import ProductThumb from "../../components/ui/ProductThumb";
import useProductLookup from "../../hooks/useProductLookup";

const PAGE_SIZE = 20;

const statusTabs = [
  { value: "all", label: "All orders" },
  { value: "placed", label: "Placed" },
  { value: "processing", label: "Processing" },
  { value: "shipped", label: "Shipped" },
  { value: "received", label: "Received" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const statusStyles = {
  placed: "bg-blue-100 text-blue-700",
  processing: "bg-amber-100 text-amber-700",
  shipped: "bg-purple-100 text-purple-700",
  received: "bg-cyan-100 text-cyan-700",
  completed: "bg-green-100 text-green-700",
  finalized: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
};

const mutedCell =
  "text-text-muted transition-colors group-hover/row:text-white/80";

const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-line px-5 py-3 text-sm font-semibold text-text transition hover:bg-white disabled:opacity-50";

const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";

const pageButton =
  "flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-blush hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent";

const formatPrice = (amount) =>
  `₦${Number(amount || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const getErrorMessage = (error) =>
  error?.response?.data?.message ||
  error?.message ||
  "Something went wrong. Please try again.";

const getReference = (order) => order?.reference || `Order #${order?.id}`;

function StatusBadge({ status }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold capitalize ${
        statusStyles[status] || "bg-gray-100 text-gray-600"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {String(status || "unknown").replaceAll("_", " ")}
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
        <p className="break-words text-2xl font-extrabold leading-tight text-text transition-colors duration-200 group-hover:text-white">
          {value}
        </p>
        <p className="mt-2 text-sm text-text-muted transition-colors duration-200 group-hover:text-white/75">
          {description}
        </p>
      </div>
    </div>
  );
}

function SummaryCard({ label, value, description, icon: Icon }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-dark text-white">
        <Icon size={20} />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-text-muted">{label}</p>
        <p className="break-words text-lg font-extrabold leading-tight text-text">
          {value}
        </p>
        <p className="text-xs text-text-muted">{description}</p>
      </div>
    </div>
  );
}

function AmountSection({ title, icon: Icon, rows }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <h3 className="mb-2 flex items-center gap-2 font-extrabold text-text">
        <Icon size={18} className="text-primary" />
        {title}
      </h3>

      {rows.map(([label, value, negative]) => (
        <div
          key={label}
          className="flex items-center justify-between gap-4 border-b border-line py-3 last:border-0"
        >
          <span className="text-sm text-text-muted">{label}</span>
          <span
            className={`text-right text-sm font-semibold ${
              negative ? "text-red-600" : "text-text"
            }`}
          >
            {formatPrice(value)}
          </span>
        </div>
      ))}
    </section>
  );
}

function Loading({ text }) {
  return (
    <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-text-muted">
      <Loader2 size={20} className="animate-spin" />
      {text}
    </div>
  );
}

export default function Reconciliation() {
  const { showToast } = useToast();
  const getProduct = useProductLookup();
  const activeOrderId = useRef(null);

  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loadingOrders, setLoadingOrders] = useState(true);

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState(false);

  const [notes, setNotes] = useState("");
  const [finalizing, setFinalizing] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const productOf = (order) => getProduct(order?.group, order?.group_id);

  const loadOrders = useCallback(async () => {
    setLoadingOrders(true);

    try {
      const params = { page: pagination.page, limit: pagination.limit };
      if (statusFilter !== "all") params.status = statusFilter;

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
      setLoadingOrders(false);
    }
  }, [pagination.page, pagination.limit, statusFilter, showToast]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const filteredOrders = orders.filter((order) =>
    [
      order.reference,
      order.group?.name,
      productOf(order).name,
      order.supplier_name,
      order.status,
      order.id,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );

  // The ref check stops a slow response from showing under another order.
  const loadPreview = async (orderId) => {
    setLoadingPreview(true);

    try {
      const response = await reconciliationService.preview(orderId);
      if (activeOrderId.current === orderId) {
        setPreview(response?.data || null);
      }
      return true;
    } catch (error) {
      if (activeOrderId.current === orderId) {
        setPreview(null);
        showToast(getErrorMessage(error), "error");
      }
      return false;
    } finally {
      if (activeOrderId.current === orderId) setLoadingPreview(false);
    }
  };

  const loadHistory = async (orderId) => {
    setLoadingHistory(true);
    setHistoryError(false);

    try {
      const response = await reconciliationService.getHistory(orderId);
      if (activeOrderId.current === orderId) {
        setHistory(response?.data?.reconciliations || []);
      }
    } catch (error) {
      if (activeOrderId.current === orderId) {
        setHistory([]);
        setHistoryError(true);
        showToast(getErrorMessage(error), "error");
      }
    } finally {
      if (activeOrderId.current === orderId) setLoadingHistory(false);
    }
  };

  const openOrder = (order) => {
    activeOrderId.current = order.id;
    setSelectedOrder(order);
    setActiveTab("overview");
    setPreview(null);
    setHistory([]);
    setNotes("");
    loadPreview(order.id);
    loadHistory(order.id);
  };

  const closeOrder = () => {
    if (finalizing) return;
    activeOrderId.current = null;
    setSelectedOrder(null);
    setShowConfirm(false);
  };

  const refreshPreview = async () => {
    const orderId = selectedOrder.id;
    const [ok] = await Promise.all([loadPreview(orderId), loadHistory(orderId)]);
    if (ok) showToast("Reconciliation preview refreshed.", "success");
  };

  const handleFinalize = async () => {
    if (!selectedOrder || finalizing) return;

    setFinalizing(true);

    try {
      await reconciliationService.finalize(selectedOrder.id, notes.trim());
      showToast("Reconciliation finalized successfully.", "success");
      setShowConfirm(false);
      setNotes("");
      await Promise.all([
        loadPreview(selectedOrder.id),
        loadHistory(selectedOrder.id),
      ]);
    } catch (error) {
      showToast(getErrorMessage(error), "error");
    } finally {
      setFinalizing(false);
    }
  };

  const changePage = (nextPage) => {
    if (nextPage < 1 || nextPage > pagination.totalPages) return;
    setPagination((current) => ({ ...current, page: nextPage }));
  };

  const changeStatus = (status) => {
    setStatusFilter(status);
    setPagination((current) => ({ ...current, page: 1 }));
  };

  const totals = preview?.totals || {};
  const groupBalance = Number(preview?.group_balance || 0);
  const surplus = Number(preview?.distributable_surplus || 0);

  const outstandingIssues = [
    {
      label: "Unpaid member refunds",
      amount: Number(totals.member_refunds_outstanding || 0),
    },
    {
      label: "Unpaid delivery fees",
      amount: Number(totals.delivery_fees_outstanding || 0),
    },
    {
      label: "Group shortfall",
      amount: Number(totals.group_shortfall || 0),
    },
  ].filter((issue) => issue.amount > 0);

  const hasOutstandingIssues = outstandingIssues.length > 0;
  const isReconciled = history.length > 0;

  const reconciliationLabel = loadingHistory
    ? "Checking status..."
    : historyError
      ? "Status unavailable"
      : isReconciled
        ? "Previously reconciled"
        : "Not yet reconciled";

  const reconciliationStyle =
    loadingHistory || historyError
      ? "bg-gray-100 text-gray-600"
      : isReconciled
        ? "bg-green-100 text-green-700"
        : "bg-amber-100 text-amber-700";

  const countOnPage = (status) =>
    orders.filter((order) => order.status === status).length;

  const pageCost = orders.reduce(
    (total, order) => total + Number(order.actual_total_cost || 0),
    0
  );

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
          <p className="font-bold">{getReference(order)}</p>
          <p className={`mt-0.5 text-xs ${mutedCell}`}>
            {formatDate(order.createdAt)}
          </p>
        </div>
      ),
    },
    {
      key: "product",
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
      key: "status",
      label: "Status",
      render: (order) => <StatusBadge status={order.status} />,
    },
    {
      key: "actions",
      label: "Action",
      headerClassName: "text-right",
      cellClassName: "text-right",
      render: (order) => (
        <button
          type="button"
          title="Review finances"
          aria-label="Review finances"
          onClick={(event) => {
            event.stopPropagation();
            openOrder(order);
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
          : "Orders available for reconciliation will appear here."}
      </p>
    </div>
  );

  const product = selectedOrder ? productOf(selectedOrder) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-text sm:text-3xl">
            Reconciliation
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            Review group finances and finalize order reconciliation records.
          </p>
        </div>

        <button
          type="button"
          onClick={loadOrders}
          disabled={loadingOrders}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          <RefreshCw size={17} className={loadingOrders ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Orders"
          value={loadingOrders ? "..." : pagination.total}
          description="Matching the selected filter"
          icon={ShoppingBag}
        />
        <StatCard
          label="Received"
          value={loadingOrders ? "..." : countOnPage("received")}
          description="On this page"
          icon={PackageCheck}
        />
        <StatCard
          label="Completed"
          value={loadingOrders ? "..." : countOnPage("completed")}
          description="On this page"
          icon={CheckCircle2}
        />
        <StatCard
          label="Purchase Cost"
          value={loadingOrders ? "..." : formatPrice(pageCost)}
          description="Recorded cost on this page"
          icon={Banknote}
        />
      </div>

      <section className="space-y-5 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6">
        <div className="flex gap-6 overflow-x-auto border-b border-line">
          {statusTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => changeStatus(tab.value)}
              className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-semibold transition-colors ${
                statusFilter === tab.value
                  ? "border-primary-dark text-primary-dark"
                  : "border-transparent text-text-muted hover:text-primary"
              }`}
            >
              {tab.label}
            </button>
          ))}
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
          loading={loadingOrders}
          emptyMessage={emptyMessage}
          onRowClick={openOrder}
        />

        {!loadingOrders && orders.length > 0 && (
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
                className={pageButton}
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
                className={pageButton}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Reconciliation details modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeOrder();
          }}
        >
          <div className="my-auto flex max-h-[95vh] w-full max-w-5xl animate-fade-up flex-col overflow-hidden rounded-3xl border border-line bg-cream shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <ProductThumb product={product} size="h-12 w-12" />
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-extrabold text-text">
                    {getReference(selectedOrder)}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <p className="truncate text-xs text-text-muted">
                      {product.name} ·{" "}
                      {selectedOrder.group?.name || "Purchasing group"}
                    </p>

                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-bold ${reconciliationStyle}`}
                    >
                      {reconciliationLabel}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={closeOrder}
                className="shrink-0 rounded-lg p-2 text-text-muted transition hover:bg-blush hover:text-primary"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex shrink-0 gap-6 overflow-x-auto border-b border-line px-5 sm:px-6">
              {[
                ["overview", "Financial overview"],
                ["finalize", "Finalize"],
                ["history", `History (${history.length})`],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setActiveTab(value)}
                  className={`-mb-px whitespace-nowrap border-b-2 py-3 text-sm font-semibold transition-colors ${
                    activeTab === value
                      ? "border-primary-dark text-primary-dark"
                      : "border-transparent text-text-muted hover:text-primary"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
              {activeTab === "history" ? (
                loadingHistory ? (
                  <Loading text="Loading history..." />
                ) : historyError ? (
                  <p className="py-12 text-center text-sm text-text-muted">
                    History could not be loaded. Use Refresh preview to try
                    again.
                  </p>
                ) : history.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line bg-white py-12 text-center">
                    <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary">
                      <History size={26} />
                    </span>
                    <p className="mt-3 font-bold text-text">No records yet</p>
                    <p className="mt-1 text-sm text-text-muted">
                      Finalized reconciliations will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {history.map((record) => (
                      <div
                        key={record.id}
                        className="rounded-2xl border border-line bg-white p-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h4 className="font-extrabold text-text">
                              Revision {record.revision}
                            </h4>
                            <p className="mt-1 text-xs text-text-muted">
                              Finalized {formatDate(record.finalized_at)}
                            </p>
                          </div>
                          <StatusBadge status={record.status} />
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-4 lg:grid-cols-5">
                          {[
                            ["Member payments", record.confirmed_member_payments],
                            ["Refunds paid", record.confirmed_member_refunds],
                            ["Refunds outstanding", record.member_refunds_outstanding],
                            ["Purchase cost", record.actual_supplier_cost],
                            ["Group surplus", record.group_surplus],
                          ].map(([label, value]) => (
                            <div key={label}>
                              <p className="text-xs text-text-muted">{label}</p>
                              <p className="mt-1 text-sm font-bold text-text">
                                {formatPrice(value)}
                              </p>
                            </div>
                          ))}
                        </div>

                        {record.notes && (
                          <p className="mt-4 whitespace-pre-line rounded-xl border border-line bg-cream p-3 text-sm text-text-muted">
                            {record.notes}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )
              ) : loadingPreview ? (
                <Loading text="Calculating reconciliation..." />
              ) : !preview ? (
                <p className="py-12 text-center text-sm text-text-muted">
                  No reconciliation preview is available for this order.
                </p>
              ) : activeTab === "overview" ? (
                <div className="space-y-5">
                  <div className="flex items-center gap-4 rounded-2xl border border-line bg-white p-4">
                    <ProductThumb product={product} size="h-16 w-16" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                        Product
                      </p>
                      <p className="mt-1 break-words text-sm font-bold text-text">
                        {product.name}
                      </p>
                    </div>
                    <StatusBadge status={selectedOrder.status} />
                  </div>

                  <div className="grid gap-3 md:grid-cols-3">
                    <SummaryCard
                      label="Group balance"
                      value={formatPrice(groupBalance)}
                      description={
                        groupBalance >= 0
                          ? "After purchase cost and paid refunds"
                          : "Outstanding group shortfall"
                      }
                      icon={groupBalance >= 0 ? TrendingUp : TrendingDown}
                    />
                    <SummaryCard
                      label="Distributable surplus"
                      value={formatPrice(surplus)}
                      description="After outstanding refunds"
                      icon={Wallet}
                    />
                    <SummaryCard
                      label="Outstanding refunds"
                      value={formatPrice(totals.member_refunds_outstanding)}
                      description="Approved but not yet paid"
                      icon={AlertCircle}
                    />
                  </div>

                  <div className="grid gap-5 lg:grid-cols-2">
                    <AmountSection
                      title="Member finances"
                      icon={Wallet}
                      rows={[
                        ["Confirmed member payments", totals.confirmed_member_payments],
                        ["Confirmed member refunds", totals.confirmed_member_refunds, true],
                        ["Outstanding member refunds", totals.member_refunds_outstanding, true],
                      ]}
                    />
                    <AmountSection
                      title="Purchase and delivery costs"
                      icon={ShoppingBag}
                      rows={[
                        ["Actual purchase cost", totals.actual_supplier_cost, true],
                        ["Delivery fees collected", totals.delivery_fees_collected],
                        ["Delivery fees outstanding", totals.delivery_fees_outstanding],
                      ]}
                    />
                  </div>

                  <AmountSection
                    title="Reconciliation result"
                    icon={FileCheck}
                    rows={[
                      ["Group surplus", totals.group_surplus],
                      ["Group shortfall", totals.group_shortfall],
                      ["Group balance", groupBalance, groupBalance < 0],
                      ["Distributable surplus", surplus],
                    ]}
                  />
                </div>
              ) : (
                <div className="space-y-4">
                  {hasOutstandingIssues ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                      <div className="flex items-start gap-3">
                        <AlertCircle
                          className="mt-0.5 shrink-0 text-amber-700"
                          size={20}
                        />

                        <div className="flex-1">
                          <h3 className="font-bold text-amber-900">
                            Outstanding financial issues
                          </h3>

                          <p className="mt-1 text-sm text-amber-800">
                            Please review the following outstanding amounts
                            before finalizing.
                          </p>

                          <div className="mt-3 space-y-2">
                            {outstandingIssues.map((issue) => (
                              <div
                                key={issue.label}
                                className="flex justify-between gap-3 text-sm"
                              >
                                <span className="text-amber-900">
                                  {issue.label}
                                </span>
                                <strong className="text-amber-900">
                                  {formatPrice(issue.amount)}
                                </strong>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 p-4">
                      <CheckCircle2 className="shrink-0 text-green-700" size={20} />
                      <p className="text-sm font-semibold text-green-800">
                        No outstanding financial issues were found in this
                        reconciliation.
                      </p>
                    </div>
                  )}

                  <p className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">
                    Finalizing saves the financial report. It does not
                    automatically pay refunds, distribute surplus, collect
                    outstanding fees or settle a shortfall.
                  </p>

                  <div>
                    <label className="mb-2 block text-sm font-semibold text-text">
                      Reconciliation notes (optional)
                    </label>
                    <textarea
                      rows={4}
                      maxLength={1000}
                      value={notes}
                      onChange={(event) => setNotes(event.target.value)}
                      placeholder="Add notes about this reconciliation..."
                      className="w-full resize-none rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                    />
                    <p className="mt-1 text-right text-xs text-text-muted">
                      {notes.length}/1000
                    </p>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setShowConfirm(true)}
                      className={primaryButton}
                    >
                      <FileCheck size={17} />
                      Finalize reconciliation
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-col-reverse gap-3 border-t border-line px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button type="button" onClick={closeOrder} className={secondaryButton}>
                Close
              </button>
              <button
                type="button"
                onClick={refreshPreview}
                disabled={loadingPreview || loadingHistory || finalizing}
                className={primaryButton}
              >
                <RefreshCw
                  size={16}
                  className={loadingPreview ? "animate-spin" : ""}
                />
                Refresh preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm modal */}
      {showConfirm && selectedOrder && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !finalizing) {
              setShowConfirm(false);
            }
          }}
        >
          <div className="my-auto w-full max-w-md animate-fade-up rounded-3xl border border-line bg-cream shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="font-extrabold text-text">
                Finalize reconciliation?
              </h2>
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                disabled={finalizing}
                className="rounded-lg p-2 text-text-muted transition hover:bg-blush hover:text-primary disabled:opacity-50"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="flex items-center gap-4 rounded-xl border border-line bg-white p-4">
                <ProductThumb product={product} size="h-16 w-16" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-text">
                    {getReference(selectedOrder)}
                  </p>
                  <p className="truncate text-xs text-text-muted">
                    {product.name}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-sm text-text-muted">
                  The current financial calculations will be saved as a new
                  reconciliation revision.
                </p>

                {hasOutstandingIssues && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <p className="mb-2 text-sm font-bold text-amber-900">
                      Please note these outstanding issues:
                    </p>

                    {outstandingIssues.map((issue) => (
                      <div
                        key={issue.label}
                        className="flex justify-between gap-3 py-1 text-sm"
                      >
                        <span className="text-amber-800">{issue.label}</span>
                        <strong className="text-amber-900">
                          {formatPrice(issue.amount)}
                        </strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setShowConfirm(false)}
                  disabled={finalizing}
                  className={secondaryButton}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleFinalize}
                  disabled={finalizing || !preview}
                  className={primaryButton}
                >
                  {finalizing && <Loader2 size={17} className="animate-spin" />}
                  {finalizing ? "Finalizing..." : "Confirm and finalize"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}