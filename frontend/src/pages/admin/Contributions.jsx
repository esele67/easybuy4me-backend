import { useCallback, useEffect, useRef, useState } from "react";
import {
  Search,
  Wallet,
  Clock,
  CheckCircle2,
  X,
  Eye,
  Check,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";

import contributionService from "../../services/contributionService";
import { useToast } from "../../context/ToastContext";
import Table from "../../components/ui/Table";
import ProductThumb from "../../components/ui/ProductThumb";
import useProductLookup from "../../hooks/useProductLookup";

const PAGE_SIZE = 20;

const TABS = [
  { key: "pending", label: "Pending Payments", icon: Clock },
  { key: "approved", label: "Approved Payments", icon: CheckCircle2 },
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

const getErrorMessage = (error) =>
  error.response?.data?.message ||
  error.message ||
  "Something went wrong. Please try again.";

const mutedCell =
  "text-text-muted transition-colors group-hover/row:text-white/80";

function StatusBadge({ status }) {
  const styles = {
    pending: "bg-amber-100 text-amber-700",
    confirmed: "bg-green-100 text-green-700",
    rejected: "bg-red-100 text-red-700",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold capitalize ${
        styles[status] || "bg-gray-100 text-gray-600"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status || "Unknown"}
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
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
        {label}
      </p>
      <p className="mt-1 break-words text-sm font-semibold text-text">
        {children || "—"}
      </p>
    </div>
  );
}

export default function Contributions() {
  const { showToast } = useToast();
  const getProduct = useProductLookup();

  const [contributions, setContributions] = useState([]);
  const [activeTab, setActiveTab] = useState("pending");
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });

  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [search, setSearch] = useState("");

  const [viewingContribution, setViewingContribution] = useState(null);
  const [actionModal, setActionModal] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");

  // Ignores slow responses from a tab or page the admin has already left.
  const latestRequest = useRef(0);

  const productOf = (item) =>
    getProduct(item?.groupMember?.group, item?.groupMember?.group_id);

  const loadContributions = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setLoading(true);

    try {
      const params = { page: pagination.page, limit: pagination.limit };

      const response =
        activeTab === "approved"
          ? await contributionService.getApprovedContributions(params)
          : await contributionService.getPendingContributions(params);

      if (requestId !== latestRequest.current) return;

      const result = response?.data || {};

      setContributions(result.contributions || []);
      setPagination((current) => ({
        ...current,
        ...(result.pagination || {}),
      }));
    } catch (error) {
      if (requestId === latestRequest.current) {
        showToast(getErrorMessage(error), "error");
      }
    } finally {
      if (requestId === latestRequest.current) {
        setLoading(false);
      }
    }
  }, [activeTab, pagination.page, pagination.limit, showToast]);

  useEffect(() => {
    loadContributions();
  }, [loadContributions]);

  const changeTab = (tab) => {
    if (tab === activeTab) return;

    setActiveTab(tab);
    setSearch("");
    setContributions([]);
    setLoading(true);
    setPagination((current) => ({
      ...current,
      page: 1,
      total: 0,
      totalPages: 0,
    }));
  };

  const filteredContributions = contributions.filter((item) => {
    const member = item.groupMember || {};
    const group = member.group || {};
    const submitter = item.submitter || {};

    const searchText = [
      member.full_name,
      member.phone,
      group.name,
      productOf(item).name,
      item.reference,
      submitter.full_name,
      item.method,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return searchText.includes(search.trim().toLowerCase());
  });

  const totalPayments = pagination.total;

  const displayedAmount = contributions.reduce(
    (total, item) => total + Number(item.amount || 0),
    0
  );

  const openActionModal = (contribution, action) => {
    setActionModal({ contribution, action });
    setRejectionReason("");
  };

  const closeActionModal = () => {
    if (updatingId) return;
    setActionModal(null);
    setRejectionReason("");
  };

  const handleAction = async () => {
    const contribution = actionModal?.contribution;
    const action = actionModal?.action;

    if (!contribution || !action) return;

    if (action === "reject" && rejectionReason.trim().length < 5) {
      showToast(
        "Please provide a rejection reason of at least 5 characters.",
        "error"
      );
      return;
    }

    setUpdatingId(contribution.id);

    try {
      if (action === "verify") {
        await contributionService.verifyContribution(contribution.id);
        showToast("Payment verified successfully.", "success");
      } else {
        await contributionService.rejectContribution(
          contribution.id,
          rejectionReason.trim()
        );
        showToast("Payment rejected successfully.", "success");
      }

      setActionModal(null);

      if (viewingContribution?.id === contribution.id) {
        setViewingContribution(null);
      }

      await loadContributions();
    } catch (error) {
      showToast(getErrorMessage(error), "error");
    } finally {
      setUpdatingId(null);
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

    setPagination((current) => ({ ...current, page: nextPage }));
  };

  const firstItem =
    pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;

  const lastItem = Math.min(
    pagination.page * pagination.limit,
    pagination.total
  );

  const columns = [
    {
      key: "member",
      label: "Member",
      render: (item) => (
        <div className="text-left">
          <p className="font-bold">
            {item.groupMember?.full_name || "Unknown member"}
          </p>
          <p className={`mt-0.5 text-xs ${mutedCell}`}>
            {item.groupMember?.phone || "No phone number"}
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
                {item.groupMember?.group?.name || "—"}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: "amount",
      label: "Amount",
      render: (item) => (
        <span className="font-bold">{formatPrice(item.amount)}</span>
      ),
    },
    {
      key: "method",
      label: "Payment method",
      render: (item) => (
        <span className={`capitalize ${mutedCell}`}>
          {String(item.method || "—").replace(/_/g, " ")}
        </span>
      ),
    },
    {
      key: "date",
      label: "Payment date",
      render: (item) => (
        <span className={mutedCell}>{formatDate(item.payment_date)}</span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (item) => <StatusBadge status={item.status} />,
    },
    {
      key: "actions",
      label: "Actions",
      headerClassName: "text-right",
      cellClassName: "text-right",
      render: (item) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            title="View payment"
            aria-label="View payment"
            onClick={(event) => {
              event.stopPropagation();
              setViewingContribution(item);
            }}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-text-muted transition hover:bg-stone-100 group-hover/row:text-white group-hover/row:hover:bg-white/20"
          >
            <Eye size={18} />
          </button>

          {item.status === "pending" && (
            <>
              <button
                type="button"
                title="Verify payment"
                aria-label="Verify payment"
                disabled={updatingId === item.id}
                onClick={(event) => {
                  event.stopPropagation();
                  openActionModal(item, "verify");
                }}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-green-700 transition hover:bg-green-50 disabled:opacity-40 group-hover/row:text-white group-hover/row:hover:bg-white/20"
              >
                <Check size={19} />
              </button>

              <button
                type="button"
                title="Reject payment"
                aria-label="Reject payment"
                disabled={updatingId === item.id}
                onClick={(event) => {
                  event.stopPropagation();
                  openActionModal(item, "reject");
                }}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-primary-dark transition hover:bg-blush disabled:opacity-40 group-hover/row:text-white group-hover/row:hover:bg-white/20"
              >
                <XCircle size={19} />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  const emptyMessage = (
    <div className="flex flex-col items-center gap-2">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary">
        <CheckCircle2 size={26} />
      </span>
      <p className="font-bold text-text">
        {activeTab === "pending"
          ? "No pending payments"
          : "No approved payments yet"}
      </p>
      <p className="max-w-sm text-sm text-text-muted">
        {search
          ? "Try another search term."
          : activeTab === "pending"
            ? "All submitted payments have been reviewed."
            : "Payments approved by the admin will appear here."}
      </p>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-text sm:text-3xl">
          Contributions
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          Review and verify payments submitted by group members.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          label={
            activeTab === "pending" ? "Pending Payments" : "Approved Payments"
          }
          value={loading ? "..." : totalPayments}
          description={
            activeTab === "pending"
              ? "Awaiting admin verification"
              : "Successfully verified payments"
          }
          icon={activeTab === "pending" ? Clock : CheckCircle2}
        />

        <StatCard
          label="Payments on This Page"
          value={loading ? "..." : formatPrice(displayedAmount)}
          description="Total value currently displayed"
          icon={Wallet}
        />
      </div>

      <section className="space-y-5 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6">
        {/* Payment tabs */}
        <div className="flex flex-wrap gap-2 border-b border-line pb-4">
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              aria-pressed={activeTab === key}
              onClick={() => changeTab(key)}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition ${
                activeTab === key
                  ? "bg-primary-dark text-white shadow-sm"
                  : "bg-white text-text-muted hover:bg-blush hover:text-primary-dark"
              }`}
            >
              <Icon size={17} />
              {label}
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
            placeholder="Search by member, product, group, reference or method..."
            className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-primary"
          />
        </div>

        <Table
          columns={columns}
          data={filteredContributions}
          loading={loading}
          emptyMessage={emptyMessage}
          onRowClick={(item) => setViewingContribution(item)}
        />

        {!loading && contributions.length > 0 && (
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

      {/* Payment details modal */}
      {viewingContribution && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setViewingContribution(null);
            }
          }}
        >
          <div className="my-auto w-full max-w-2xl animate-fade-up overflow-hidden rounded-3xl border border-line bg-cream shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <ProductThumb
                  product={productOf(viewingContribution)}
                  size="h-12 w-12"
                />
                <div className="min-w-0">
                  <h2 className="text-lg font-extrabold text-text">
                    Payment details
                  </h2>
                  <p className="mt-0.5 truncate text-xs text-text-muted">
                    Contribution #{viewingContribution.id} ·{" "}
                    {productOf(viewingContribution).name}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setViewingContribution(null)}
                className="rounded-lg p-2 text-text-muted transition hover:bg-blush hover:text-primary"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="max-h-[65vh] space-y-5 overflow-y-auto p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4">
                <div>
                  <p className="text-sm font-semibold text-text-muted">
                    Submitted amount
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-primary-dark">
                    {formatPrice(viewingContribution.amount)}
                  </p>
                </div>

                <StatusBadge status={viewingContribution.status} />
              </div>

              <div className="flex items-center gap-4 rounded-2xl border border-line bg-white p-4">
                <ProductThumb
                  product={productOf(viewingContribution)}
                  size="h-16 w-16"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                    Product
                  </p>
                  <p className="mt-1 break-words text-sm font-bold text-text">
                    {productOf(viewingContribution).name}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <DetailItem label="Member">
                  {viewingContribution.groupMember?.full_name}
                </DetailItem>
                <DetailItem label="Phone">
                  {viewingContribution.groupMember?.phone}
                </DetailItem>
                <DetailItem label="Purchasing group">
                  {viewingContribution.groupMember?.group?.name}
                </DetailItem>
                <DetailItem label="Payment method">
                  <span className="capitalize">
                    {String(viewingContribution.method || "—").replace(
                      /_/g,
                      " "
                    )}
                  </span>
                </DetailItem>
                <DetailItem label="Payment reference">
                  {viewingContribution.reference}
                </DetailItem>
                <DetailItem label="Payment date">
                  {formatDate(viewingContribution.payment_date)}
                </DetailItem>
                <DetailItem label="Units">
                  {viewingContribution.groupMember?.quantity}
                </DetailItem>
                <DetailItem label="Member's total amount due">
                  {formatPrice(viewingContribution.groupMember?.amount_due)}
                </DetailItem>
              </div>

              <div className="border-t border-line pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Payment notes
                </p>
                <p className="mt-1 whitespace-pre-line text-sm text-text">
                  {viewingContribution.notes || "No additional notes."}
                </p>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-line px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                onClick={() => setViewingContribution(null)}
                className="rounded-xl border border-line px-5 py-3 text-sm font-semibold text-text transition hover:bg-white"
              >
                Close
              </button>

              {viewingContribution.status === "pending" && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      openActionModal(viewingContribution, "reject")
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-primary-dark px-5 py-3 text-sm font-semibold text-primary-dark transition hover:bg-blush"
                  >
                    <XCircle size={16} />
                    Reject
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openActionModal(viewingContribution, "verify")
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90"
                  >
                    <Check size={16} />
                    Verify payment
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Verify / reject confirmation modal */}
      {actionModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeActionModal();
          }}
        >
          <div className="w-full max-w-md animate-fade-up rounded-3xl border border-line bg-cream shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h2 className="font-extrabold text-text">
                  {actionModal.action === "verify"
                    ? "Verify payment"
                    : "Reject payment"}
                </h2>
                <p className="mt-1 text-xs text-text-muted">
                  {actionModal.action === "verify"
                    ? "Confirm that you have received this payment."
                    : "Provide a reason for rejecting this payment."}
                </p>
              </div>

              <button
                type="button"
                onClick={closeActionModal}
                disabled={Boolean(updatingId)}
                className="rounded-lg p-2 text-text-muted transition hover:bg-blush hover:text-primary disabled:opacity-50"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="flex items-center gap-4 rounded-xl border border-line bg-white p-4">
                <ProductThumb
                  product={productOf(actionModal.contribution)}
                  size="h-16 w-16"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-text">
                    {actionModal.contribution.groupMember?.full_name}
                  </p>
                  <p className="truncate text-xs text-text-muted">
                    {productOf(actionModal.contribution).name}
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-primary-dark">
                    {formatPrice(actionModal.contribution.amount)}
                  </p>
                </div>
              </div>

              {actionModal.action === "reject" && (
                <div>
                  <label className="mb-2 block text-sm font-semibold text-text">
                    Rejection reason *
                  </label>
                  <textarea
                    value={rejectionReason}
                    onChange={(event) => setRejectionReason(event.target.value)}
                    rows={4}
                    maxLength={500}
                    placeholder="Explain why this payment is being rejected..."
                    className="w-full resize-none rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                  />
                  <p className="mt-1 text-right text-xs text-text-muted">
                    {rejectionReason.length}/500
                  </p>
                </div>
              )}

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeActionModal}
                  disabled={Boolean(updatingId)}
                  className="rounded-xl border border-line px-5 py-3 text-sm font-semibold text-text transition hover:bg-white disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleAction}
                  disabled={
                    Boolean(updatingId) ||
                    (actionModal.action === "reject" &&
                      rejectionReason.trim().length < 5)
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {updatingId ? (
                    <Loader2 size={17} className="animate-spin" />
                  ) : actionModal.action === "verify" ? (
                    <Check size={17} />
                  ) : (
                    <XCircle size={17} />
                  )}
                  {updatingId
                    ? "Processing..."
                    : actionModal.action === "verify"
                      ? "Confirm payment"
                      : "Reject payment"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}