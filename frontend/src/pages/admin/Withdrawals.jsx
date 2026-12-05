import { useCallback, useEffect, useState } from "react";
import {
  Search,
  Eye,
  Check,
  XCircle,
  X,
  CalendarPlus,
  Clock,
  CheckCircle2,
  RefreshCw,
  LogOut,
  Loader2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import withdrawalService from "../../services/withdrawalService";
import { useToast } from "../../context/ToastContext";
import Table from "../../components/ui/Table";
import ProductThumb from "../../components/ui/ProductThumb";
import useProductLookup from "../../hooks/useProductLookup";

const LIMIT = 10;

const tabs = [
  { value: "all", label: "All requests" },
  { value: "overdue", label: "Overdue replacements" },
];

const statusStyles = {
  requested: "bg-blue-100 text-blue-700",
  rejected: "bg-red-100 text-red-700",
  awaiting_replacement: "bg-amber-100 text-amber-700",
  completed: "bg-green-100 text-green-700",
  cancelled: "bg-gray-100 text-gray-600",
};

const mutedCell =
  "text-text-muted transition-colors group-hover/row:text-white/80";

const inputClass =
  "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary";

const iconButton =
  "flex h-10 w-10 items-center justify-center rounded-lg transition group-hover/row:text-white group-hover/row:hover:bg-white/20";

const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-line px-5 py-3 text-sm font-semibold text-text transition hover:bg-white disabled:opacity-50";

const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";

const pageButton =
  "flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-blush hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent";

const formatMoney = (amount) =>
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

const getErrorMessage = (error) =>
  error?.response?.data?.message ||
  error?.message ||
  "Something went wrong. Please try again.";

const getUser = (item) => item?.groupMember?.user;

const getMemberName = (item) =>
  item?.groupMember?.full_name || getUser(item)?.full_name || "Unknown member";

const getGroupName = (item) => item?.groupMember?.group?.name || "Unknown group";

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

function Modal({ title, subtitle, product, size = "max-w-md", onClose, children }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={`my-auto w-full ${size} animate-fade-up overflow-hidden rounded-3xl border border-line bg-cream shadow-2xl`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <ProductThumb product={product} size="h-12 w-12" />
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold text-text">{title}</h2>
              <p className="truncate text-xs text-text-muted">
                {subtitle} · {product.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg p-2 text-text-muted transition hover:bg-blush hover:text-primary"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

export default function Withdrawals() {
  const { showToast } = useToast();
  const getProduct = useProductLookup();

  const [withdrawals, setWithdrawals] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: LIMIT,
    total: 0,
    totalPages: 0,
  });

  const [page, setPage] = useState(1);
  const [activeTab, setActiveTab] = useState("all");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  const [modal, setModal] = useState(null);
  const [decisionNote, setDecisionNote] = useState("");
  const [extensionDays, setExtensionDays] = useState("3");
  const [extensionNote, setExtensionNote] = useState("");

  const productOf = (item) =>
    getProduct(item?.groupMember?.group, item?.groupMember?.group_id);

  const fetchWithdrawals = useCallback(async () => {
    setLoading(true);

    try {
      const params = { page, limit: LIMIT };

      if (activeTab === "all" && statusFilter) params.status = statusFilter;

      const response =
        activeTab === "overdue"
          ? await withdrawalService.getOverdue(params)
          : await withdrawalService.getAll(params);

      const result = response?.data || {};

      setWithdrawals(result.withdrawals || []);
      setPagination(
        result.pagination || { page, limit: LIMIT, total: 0, totalPages: 0 }
      );
    } catch (error) {
      showToast(getErrorMessage(error), "error");
      setWithdrawals([]);
    } finally {
      setLoading(false);
    }
  }, [page, activeTab, statusFilter, showToast]);

  useEffect(() => {
    fetchWithdrawals();
  }, [fetchWithdrawals]);

  const filteredWithdrawals = withdrawals.filter((item) =>
    [
      getMemberName(item),
      getUser(item)?.email,
      item.groupMember?.phone,
      getGroupName(item),
      productOf(item).name,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );

  const countOnPage = (status) =>
    withdrawals.filter((item) => item.status === status).length;

  const openModal = (type, withdrawal, decision) => {
    setDecisionNote("");
    setExtensionDays("3");
    setExtensionNote("");
    setModal({ type, withdrawal, decision });
  };

  const closeModal = () => {
    if (!actionLoading) setModal(null);
  };

  const runAction = async (callback, fallbackMessage) => {
    setActionLoading(true);

    try {
      const response = await callback();
      showToast(response?.message || fallbackMessage, "success");
      setModal(null);
      await fetchWithdrawals();
    } catch (error) {
      showToast(getErrorMessage(error), "error");
    } finally {
      setActionLoading(false);
    }
  };

  const handleReview = (event) => {
    event.preventDefault();

    runAction(
      () =>
        withdrawalService.review(
          modal.withdrawal.id,
          modal.decision,
          decisionNote.trim()
        ),
      `Withdrawal request ${
        modal.decision === "approve" ? "approved" : "rejected"
      } successfully.`
    );
  };

  const handleExtension = (event) => {
    event.preventDefault();

    const days = Number(extensionDays);

    if (!Number.isInteger(days) || days <= 0) {
      showToast("Enter a valid number of extension days.", "error");
      return;
    }

    runAction(
      () =>
        withdrawalService.extendDeadline(
          modal.withdrawal.id,
          days,
          extensionNote.trim()
        ),
      "Replacement deadline extended successfully."
    );
  };

  const changeTab = (tab) => {
    setActiveTab(tab);
    setStatusFilter("");
    setPage(1);
  };

  const columns = [
    {
      key: "member",
      label: "Member",
      render: (item) => (
        <div className="text-left">
          <p className="font-bold">{getMemberName(item)}</p>
          <p className={`mt-0.5 text-xs ${mutedCell}`}>
            {getUser(item)?.email ||
              item.groupMember?.phone ||
              "No contact information"}
          </p>
        </div>
      ),
    },
    {
      key: "group",
      label: "Product / group",
      render: (item) => {
        const product = productOf(item);

        return (
          <div className="flex items-center gap-3 text-left">
            <ProductThumb product={product} />
            <div className="min-w-0">
              <p className="max-w-xs truncate font-bold">{product.name}</p>
              <p className={`mt-0.5 max-w-xs truncate text-xs ${mutedCell}`}>
                {getGroupName(item)}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: "requested",
      label: "Requested",
      render: (item) => (
        <span className={mutedCell}>{formatDate(item.requested_at)}</span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (item) => <StatusBadge status={item.status} />,
    },
    {
      key: "deadline",
      label: "Replacement deadline",
      render: (item) => (
        <span className={mutedCell}>
          {formatDate(item.replacement_deadline)}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      headerClassName: "text-right",
      cellClassName: "text-right",
      render: (item) => {
        const action = (event, ...args) => {
          event.stopPropagation();
          openModal(...args);
        };

        return (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              title="View details"
              aria-label="View details"
              onClick={(event) => action(event, "details", item)}
              className={`${iconButton} text-text-muted hover:bg-stone-100`}
            >
              <Eye size={18} />
            </button>

            {item.status === "requested" && (
              <>
                <button
                  type="button"
                  title="Approve request"
                  aria-label="Approve request"
                  onClick={(event) => action(event, "review", item, "approve")}
                  className={`${iconButton} text-green-700 hover:bg-green-50`}
                >
                  <Check size={19} />
                </button>
                <button
                  type="button"
                  title="Reject request"
                  aria-label="Reject request"
                  onClick={(event) => action(event, "review", item, "reject")}
                  className={`${iconButton} text-primary-dark hover:bg-blush`}
                >
                  <XCircle size={19} />
                </button>
              </>
            )}

            {item.status === "awaiting_replacement" &&
              activeTab === "overdue" && (
                <button
                  type="button"
                  title="Extend deadline"
                  aria-label="Extend deadline"
                  onClick={(event) => action(event, "extend", item)}
                  className={`${iconButton} text-amber-700 hover:bg-amber-50`}
                >
                  <CalendarPlus size={18} />
                </button>
              )}
          </div>
        );
      },
    },
  ];

  const emptyMessage = (
    <div className="flex flex-col items-center gap-2">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary">
        <LogOut size={26} />
      </span>
      <p className="font-bold text-text">No withdrawal requests found</p>
      <p className="max-w-sm text-sm text-text-muted">
        {search
          ? "Try another search term."
          : "Matching withdrawal requests will appear here."}
      </p>
    </div>
  );

  const item = modal?.withdrawal;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-text sm:text-3xl">
            Withdrawals
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            Review withdrawal requests and manage replacement deadlines.
          </p>
        </div>

      
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Requests"
          value={loading ? "..." : pagination.total || 0}
          description="Matching the selected view"
          icon={LogOut}
        />
        <StatCard
          label="Pending Review"
          value={loading ? "..." : countOnPage("requested")}
          description="On this page"
          icon={Clock}
        />
        <StatCard
          label="Awaiting Replacement"
          value={loading ? "..." : countOnPage("awaiting_replacement")}
          description="On this page"
          icon={RefreshCw}
        />
        <StatCard
          label="Completed"
          value={loading ? "..." : countOnPage("completed")}
          description="On this page"
          icon={CheckCircle2}
        />
      </div>

      <section className="space-y-5 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6">
        <div className="flex gap-6 overflow-x-auto border-b border-line">
          {tabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => changeTab(tab.value)}
              className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-semibold transition-colors ${
                activeTab === tab.value
                  ? "border-primary-dark text-primary-dark"
                  : "border-transparent text-text-muted hover:text-primary"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          className={`grid gap-3 ${
            activeTab === "all" ? "md:grid-cols-[1fr_220px]" : ""
          }`}
        >
          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search current page by member, product or group..."
              className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-primary"
            />
          </div>

          {activeTab === "all" && (
            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-line bg-white px-3 py-3 text-sm outline-none focus:border-primary"
            >
              <option value="">All statuses</option>
              <option value="requested">Requested</option>
              <option value="awaiting_replacement">Awaiting replacement</option>
              <option value="completed">Completed</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </select>
          )}
        </div>

        <Table
          columns={columns}
          data={filteredWithdrawals}
          loading={loading}
          emptyMessage={emptyMessage}
          onRowClick={(row) => openModal("details", row)}
        />

        {!loading && pagination.totalPages > 1 && (
          <div className="flex items-center justify-end gap-1 text-sm text-text-muted">
            <button
              type="button"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
              className={pageButton}
            >
              <ChevronLeft size={18} />
            </button>
            <span className="px-2 font-semibold">
              Page {page} of {pagination.totalPages}
            </span>
            <button
              type="button"
              aria-label="Next page"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((current) => current + 1)}
              className={pageButton}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </section>

      {modal?.type === "review" && (
        <Modal
          title={
            modal.decision === "approve"
              ? "Approve withdrawal"
              : "Reject withdrawal"
          }
          subtitle={getMemberName(item)}
          product={productOf(item)}
          onClose={closeModal}
        >
          <form onSubmit={handleReview} className="space-y-4">
            {modal.decision === "approve" && (
              <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
                Approving this request will move the member's membership to
                withdrawing and start the group's replacement period.
              </p>
            )}

            <div>
              <label className="mb-2 block text-sm font-semibold text-text">
                Decision note (optional)
              </label>
              <textarea
                value={decisionNote}
                onChange={(event) => setDecisionNote(event.target.value)}
                rows={3}
                placeholder="Add a note about this decision..."
                className={`${inputClass} resize-none`}
              />
            </div>

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeModal}
                disabled={actionLoading}
                className={secondaryButton}
              >
                Cancel
              </button>
              <button type="submit" disabled={actionLoading} className={primaryButton}>
                {actionLoading && <Loader2 size={17} className="animate-spin" />}
                {actionLoading
                  ? "Processing..."
                  : modal.decision === "approve"
                    ? "Confirm approval"
                    : "Confirm rejection"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {modal?.type === "extend" && (
        <Modal
          title="Extend deadline"
          subtitle={getMemberName(item)}
          product={productOf(item)}
          onClose={closeModal}
        >
          <form onSubmit={handleExtension} className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-semibold text-text">
                Additional days
              </label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={extensionDays}
                onChange={(event) => setExtensionDays(event.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-text">
                Reason for extension (optional)
              </label>
              <textarea
                rows={3}
                value={extensionNote}
                onChange={(event) => setExtensionNote(event.target.value)}
                placeholder="Enter the reason for extending this deadline..."
                className={`${inputClass} resize-none`}
              />
            </div>

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeModal}
                disabled={actionLoading}
                className={secondaryButton}
              >
                Cancel
              </button>
              <button type="submit" disabled={actionLoading} className={primaryButton}>
                {actionLoading && <Loader2 size={17} className="animate-spin" />}
                {actionLoading ? "Saving..." : "Extend deadline"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {modal?.type === "details" && (
        <Modal
          title="Withdrawal details"
          subtitle={`Request #${item.id}`}
          product={productOf(item)}
          size="max-w-2xl"
          onClose={closeModal}
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4">
              <div>
                <p className="text-sm font-semibold text-text-muted">
                  Approved refund amount
                </p>
                <p className="mt-1 text-2xl font-extrabold text-primary-dark">
                  {formatMoney(item.refund_amount)}
                </p>
              </div>
              <StatusBadge status={item.status} />
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-line bg-white p-4">
              <ProductThumb product={productOf(item)} size="h-16 w-16" />
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Product
                </p>
                <p className="mt-1 break-words text-sm font-bold text-text">
                  {productOf(item).name}
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <DetailItem label="Member">{getMemberName(item)}</DetailItem>
              <DetailItem label="Email">{getUser(item)?.email}</DetailItem>
              <DetailItem label="Phone">
                {getUser(item)?.phone || item.groupMember?.phone}
              </DetailItem>
              <DetailItem label="Purchasing group">{getGroupName(item)}</DetailItem>
              <DetailItem label="Quantity reserved">
                {item.groupMember?.quantity}
              </DetailItem>
              <DetailItem label="Amount due">
                {formatMoney(item.groupMember?.amount_due)}
              </DetailItem>
              <DetailItem label="Requested on">
                {formatDate(item.requested_at)}
              </DetailItem>
              <DetailItem label="Replacement deadline">
                {formatDate(item.replacement_deadline)}
              </DetailItem>
              <DetailItem label="After withdrawal cutoff">
                {item.after_cutoff ? "Yes" : "No"}
              </DetailItem>
              <DetailItem label="Penalty amount">
                {formatMoney(item.penalty_amount)}
              </DetailItem>
              <DetailItem label="Penalty waived">
                {item.penalty_waived ? "Yes" : "No"}
              </DetailItem>
              <DetailItem label="Platform penalty share">
                {formatMoney(item.platform_share)}
              </DetailItem>
              <DetailItem label="Group penalty share">
                {formatMoney(item.group_share)}
              </DetailItem>
              <DetailItem label="Decision made by">
                {item.decidedBy?.full_name}
              </DetailItem>
              <DetailItem label="Decision date">
                {formatDate(item.decided_at)}
              </DetailItem>
            </div>

            <div className="space-y-4 border-t border-line pt-4">
              <DetailItem label="Member's reason">
                {item.reason || "No reason provided."}
              </DetailItem>
              <DetailItem label="Admin decision note">
                {item.decision_note || "No decision note."}
              </DetailItem>
            </div>

            <div className="flex justify-end">
              <button type="button" onClick={closeModal} className={secondaryButton}>
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}