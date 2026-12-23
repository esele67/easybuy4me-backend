import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Truck,
  Package,
  CheckCircle2,
  Clock,
  Search,
  Eye,
  Loader2,
  X,
  User,
  CreditCard,
  AlertTriangle,
  ClipboardCheck,
  Plus,
  Banknote,
  UserCheck,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import deliveryService from "../../services/deliveryService";
import { useToast } from "../../context/ToastContext";
import Table from "../../components/ui/Table";
import PersonCell from "../../components/common/PersonCell";
import { deliveryLabel } from "../../components/member/DeliveryFeePanel";
import ProductThumb from "../../components/ui/ProductThumb";
import useProductLookup from "../../hooks/useProductLookup";

const PAGE_SIZE = 20;
const DEFAULT_PAGINATION = { page: 1, limit: PAGE_SIZE, total: 0, totalPages: 1 };

const statusTabs = [
  { value: "all", label: "All deliveries" },
  { value: "pending", label: "Awaiting payment" },
  { value: "out_for_delivery", label: "Out for delivery" },
  { value: "ready", label: "Ready for pickup" },
  { value: "issue_reported", label: "Issue reported" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

// How often the open page checks for new reports and confirmations.
const REFRESH_MS = 30000;

const initialResolveForm = { outcome: "retry", note: "" };

const lastIssue = (delivery) => delivery?.issue_history?.at(-1);

const roleOf = (delivery) =>
  delivery?.groupMember?.user?.role === "group_leader" ? "Group leader" : "Member";

const adjustmentTypes = [
  ["replacement_for_damaged", "Replacement for damaged items"],
  ["replacement_for_missing", "Replacement for missing items"],
  ["refund_for_damaged", "Refund for damaged items"],
  ["refund_for_missing", "Refund for missing items"],
];

const initialGoodsForm = { quantity_received: "", quantity_damaged: "0" };

const initialAdjustmentForm = {
  type: "replacement_for_damaged",
  quantity: "",
  member_refund_amount: "",
  notes: "",
};

const getInitialRefundForm = () => ({
  amount: "",
  method: "bank_transfer",
  payment_date: new Date().toISOString().slice(0, 10),
  reference: "",
  notes: "",
});

const formatMoney = (value) =>
  `₦${Number(value || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatWith = (value, format) => {
  const parsed = value ? new Date(value) : null;
  return parsed && !Number.isNaN(parsed.getTime()) ? format(parsed) : "—";
};

const formatDate = (value) =>
  formatWith(value, (date) =>
    date.toLocaleDateString("en-NG", {
      day: "numeric",
      month: "short",
      year: "numeric",
    })
  );

const formatDateTime = (value) =>
  formatWith(value, (date) =>
    date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })
  );

const titleCase = (value) =>
  String(value || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const getErrorMessage = (error) =>
  error?.response?.data?.message ||
  error?.message ||
  "Something went wrong. Please try again.";

const statusStyles = {
  pending: "bg-amber-100 text-amber-700",
  ready: "bg-blue-100 text-blue-700",
  out_for_delivery: "bg-purple-100 text-purple-700",
  issue_reported: "bg-red-100 text-red-700",
  completed: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
  paid: "bg-green-100 text-green-700",
  unpaid: "bg-amber-100 text-amber-700",
  none: "bg-gray-100 text-gray-600",
};

const mutedCell = "text-text-muted transition-colors group-hover/row:text-white/80";

const inputClass =
  "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary";

const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";
const buttonPrimary = `${buttonBase} bg-primary-dark px-5 py-3 text-white hover:opacity-90`;
const buttonSecondary = `${buttonBase} border border-line px-5 py-3 text-text hover:bg-white`;
const inlinePrimary = `${buttonBase} bg-primary-dark px-4 py-2.5 text-white hover:opacity-90`;
const inlineSecondary = `${buttonBase} border border-line bg-white px-4 py-2.5 text-text hover:bg-blush`;

const unwrapData = (response) => response?.data ?? response ?? {};

const getResult = (response) => {
  const data = unwrapData(response);
  return data.data || data;
};

const getDeliveryFromResponse = (response) => {
  const data = unwrapData(response);
  return data.delivery || data;
};

const getListFromResponse = (response) => {
  const result = getResult(response);
  return {
    deliveries: result.deliveries || [],
    pagination: result.pagination || DEFAULT_PAGINATION,
  };
};

const getUsersFromResponse = (response) => {
  const result = getResult(response);
  return Array.isArray(result) ? result : result.users || result.rows || [];
};

const isRefundType = (adjustment) =>
  String(adjustment?.type || "").startsWith("refund");

const isReplacementType = (adjustment) =>
  String(adjustment?.type || "").startsWith("replacement");

const isPositive = (value) => Number.isFinite(value) && value > 0;

// Binds an input to one key of a form state object.
const feeFilters = [
  ["all", "All fee payments"],
  ["unpaid", "Unpaid"],
  ["paid", "Paid, awaiting confirmation"],
  ["confirmed", "Confirmed"],
];

const FEE_STAGES = {
  none: ["No fee", "bg-gray-100 text-gray-600"],
  unpaid: ["Unpaid", "bg-amber-100 text-amber-700"],
  to_confirm: ["Paid, confirm now", "bg-green-100 text-green-700"],
  confirmed: ["Confirmed", "bg-primary-dark text-white"],
  unverified: ["Paid, not verified", "bg-red-100 text-red-700"],
};

// Verified means Paystack itself reported success for the stored reference.
const isVerified = (delivery) =>
  Boolean(
    delivery?.feePayments?.some(
      (payment) =>
        payment.status === "success" && payment.reference === delivery.fee_reference
    )
  );

const feeStage = (delivery) => {
  if (delivery?.fee_status === "unpaid") return "unpaid";
  if (delivery?.fee_status !== "paid") return "none";
  if (delivery.fee_confirmed_at) return "confirmed";
  return isVerified(delivery) ? "to_confirm" : "unverified";
};

function FeeBadge({ delivery }) {
  const [label, tone] = FEE_STAGES[feeStage(delivery)];
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${tone}`}>
      {label}
    </span>
  );
}

const bind = (form, setForm, key) => ({
  value: form[key],
  onChange: (event) => setForm({ ...form, [key]: event.target.value }),
});

function StatusBadge({ delivery }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${
        statusStyles[delivery.status] || "bg-gray-100 text-gray-600"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {deliveryLabel(delivery)}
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

// Action modal: same structure as the Purchasing Groups modals.
function Modal({ title, subtitle, product, onClose, size = "max-w-xl", children }) {
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={`my-auto w-full ${size} animate-fade-up overflow-hidden rounded-3xl border border-line bg-cream shadow-2xl`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {product && <ProductThumb product={product} size="h-12 w-12" />}
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold text-text">{title}</h2>
              {product && (
                <p className="truncate text-xs font-semibold text-text">
                  {product.name}
                </p>
              )}
              {subtitle && <p className="mt-1 text-xs text-text-muted">{subtitle}</p>}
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

        <div className="max-h-[65vh] overflow-y-auto p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

// Label + input/select/textarea. Extra props go straight to the control.
function Field({ label, hint, as: Tag = "input", children, ...props }) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold text-text">{label}</label>
      <Tag
        className={Tag === "textarea" ? `${inputClass} resize-none` : inputClass}
        {...props}
      >
        {children}
      </Tag>
      {hint && <p className="mt-1 text-xs text-text-muted">{hint}</p>}
    </div>
  );
}

// Modal + form + Cancel/Submit buttons.
function FormModal({
  title,
  subtitle,
  product,
  size = "max-w-md",
  onClose,
  onSubmit,
  loading,
  disabled,
  label,
  loadingLabel,
  children,
}) {
  return (
    <Modal
      title={title}
      subtitle={subtitle}
      product={product}
      size={size}
      onClose={onClose}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {children}

        <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className={buttonSecondary}
          >
            Cancel
          </button>

          <button type="submit" disabled={loading || disabled} className={buttonPrimary}>
            {loading && <Loader2 size={17} className="animate-spin" />}
            {loading ? loadingLabel : label}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function AmountCard({ label, value, hint }) {
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <p className="text-sm font-semibold text-text-muted">{label}</p>
      <p className="mt-1 text-2xl font-extrabold text-primary-dark">{value}</p>
      {hint && <p className="mt-1 text-xs text-text-muted">{hint}</p>}
    </div>
  );
}

function Section({ icon: Icon, title, className = "", children }) {
  return (
    <section className={`rounded-2xl border border-line bg-white p-5 ${className}`}>
      <h3 className="mb-2 flex items-center gap-2 font-extrabold text-text">
        <Icon size={18} className="text-primary" />
        {title}
      </h3>
      {children}
    </section>
  );
}

function DetailsRow({ label, value }) {
  return (
    <div className="flex flex-col gap-1 border-b border-line py-3 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-sm text-text-muted">{label}</span>
      <span className="break-words text-sm font-semibold text-text sm:text-right">
        {value || "—"}
      </span>
    </div>
  );
}

const Rows = ({ items }) =>
  items.map(([label, value]) => (
    <DetailsRow key={label} label={label} value={value} />
  ));

export default function Deliveries() {
  const { showToast } = useToast();
  const getProduct = useProductLookup();
  const fail = (message) => showToast(message, "error");

  const [deliveries, setDeliveries] = useState([]);
  const [pagination, setPagination] = useState(DEFAULT_PAGINATION);
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");
  const [feeFilter, setFeeFilter] = useState("all");

  const [selectedDelivery, setSelectedDelivery] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");

  const [actionModal, setActionModal] = useState(null);
  const [refundAdjustment, setRefundAdjustment] = useState(null);
  const [goodsForm, setGoodsForm] = useState(initialGoodsForm);
  const [adjustmentForm, setAdjustmentForm] = useState(initialAdjustmentForm);
  const [refundForm, setRefundForm] = useState(getInitialRefundForm);
  const [feeForm, setFeeForm] = useState({ delivery_fee: "" });
  const [selectedAgent, setSelectedAgent] = useState("");
  const [resolveForm, setResolveForm] = useState(initialResolveForm);
  const [issueView, setIssueView] = useState("open");
  const [openIssues, setOpenIssues] = useState(0);
  // Only the latest list request may update the table.
  const latestRequest = useRef(0);

  const productOf = useCallback(
    (delivery) =>
      getProduct(
        delivery?.groupMember?.group || delivery?.order?.group,
        delivery?.groupMember?.group_id || delivery?.order?.group_id
      ),
    [getProduct]
  );

  const loadDeliveries = useCallback(
    async ({ page = 1, silent = false } = {}) => {
      if (!silent) setLoading(true);
      const request = ++latestRequest.current;

      try {
        const params = { page, limit: PAGE_SIZE };
        if (statusFilter === "issue_reported" && issueView === "resolved") {
          params.issues = "resolved";
        } else if (statusFilter !== "all") {
          params.status = statusFilter;
        }
        if (methodFilter !== "all") params.method = methodFilter;
        if (feeFilter !== "all") params.fee = feeFilter;

        const response = await deliveryService.getDeliveries(params);
        if (request !== latestRequest.current) return;

        const result = getListFromResponse(response);
        setDeliveries(result.deliveries);
        setPagination((current) => ({ ...current, ...result.pagination }));
        setOpenIssues(getResult(response).open_issues || 0);
      } catch (error) {
        // A failed background refresh stays quiet and tries again later.
        if (!silent) showToast(getErrorMessage(error), "error");
      } finally {
        if (request === latestRequest.current) setLoading(false);
      }
    },
    [statusFilter, issueView, methodFilter, feeFilter, showToast]
  );

  const loadAgents = useCallback(async () => {
    try {
      const users = getUsersFromResponse(
        await deliveryService.getUsers({ limit: 100 })
      );

      setAgents(
        users.filter(
          (user) => user.role === "delivery_agent" && user.status === "active"
        )
      );
    } catch {
      setAgents([]);
    }
  }, []);

  useEffect(() => {
    loadDeliveries();
  }, [loadDeliveries]);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  useEffect(() => {
    const refresh = () => loadDeliveries({ page: pagination.page, silent: true });
    const timer = setInterval(refresh, REFRESH_MS);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [loadDeliveries, pagination.page]);

  const filteredDeliveries = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return deliveries;

    return deliveries.filter((delivery) => {
      const member = delivery.groupMember || {};

      return [
        delivery.id,
        member.full_name,
        member.phone,
        member.group?.name,
        productOf(delivery).name,
        delivery.order?.id,
        delivery.order?.reference,
        delivery.fee_reference,
        delivery.delivery_address,
        lastIssue(delivery)?.description,
        delivery.recipient_phone,
        delivery.agent_id,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
  }, [deliveries, search, productOf]);

  const stats = useMemo(() => {
    const count = (...statuses) =>
      deliveries.filter((item) => statuses.includes(item.status)).length;

    return {
      total: pagination.total || deliveries.length,
      pending: count("pending"),
      active: count("ready", "out_for_delivery"),
      completed: count("completed"),
    };
  }, [deliveries, pagination.total]);

  const firstItem =
    pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const lastItem = Math.min(pagination.page * pagination.limit, pagination.total);

  const changePage = (nextPage) => {
    if (nextPage < 1 || nextPage > pagination.totalPages || nextPage === pagination.page) {
      return;
    }
    loadDeliveries({ page: nextPage });
  };

  const refreshCurrentDelivery = async (deliveryId) => {
    setSelectedDelivery(
      getDeliveryFromResponse(await deliveryService.getDelivery(deliveryId))
    );
    await loadDeliveries({ page: pagination.page, silent: true });
  };

  const openDetails = async (delivery) => {
    setSelectedDelivery(delivery);
    setActiveTab("overview");
    setDetailLoading(true);

    try {
      setSelectedDelivery(
        getDeliveryFromResponse(await deliveryService.getDelivery(delivery.id))
      );
    } catch (error) {
      showToast(getErrorMessage(error), "error");
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetails = () => {
    if (!actionLoading) setSelectedDelivery(null);
  };

  const closeActionModal = () => {
    if (actionLoading) return;
    setActionModal(null);
    setRefundAdjustment(null);
  };

  const openAction = (type) => {
    if (!selectedDelivery) return;
    const delivery = selectedDelivery;

    if (type === "goods") {
      setGoodsForm({
        quantity_received: String(delivery.quantity_expected || ""),
        quantity_damaged: "0",
      });
    }
    if (type === "adjustment") setAdjustmentForm(initialAdjustmentForm);
    if (type === "fee") {
      setFeeForm({ delivery_fee: String(delivery.delivery_fee || "") });
    }
    if (type === "agent") setSelectedAgent(String(delivery.agent_id || ""));
    if (type === "resolve") setResolveForm(initialResolveForm);

    setActionModal(type);
  };

  const openRefundModal = (adjustment) => {
    setRefundForm(getInitialRefundForm());
    setRefundAdjustment(adjustment);
    setActionModal("refund");
  };

  const runAction = async (callback, successMessage) => {
    setActionLoading(true);

    try {
      await callback();
    } catch (error) {
      showToast(getErrorMessage(error), "error");
      setActionLoading(false);
      return;
    }

    showToast(successMessage, "success");
    setActionModal(null);
    setRefundAdjustment(null);

    try {
      if (selectedDelivery) await refreshCurrentDelivery(selectedDelivery.id);
    } catch (error) {
      showToast(getErrorMessage(error), "error");
    } finally {
      setActionLoading(false);
    }
  };

  const submitGoodsReceived = (event) => {
    event.preventDefault();

    const received = Number(goodsForm.quantity_received);
    const damaged = Number(goodsForm.quantity_damaged);
    const expected = Number(selectedDelivery.quantity_expected || 0);

    if (
      !Number.isInteger(received) ||
      !Number.isInteger(damaged) ||
      received < 0 ||
      damaged < 0
    ) {
      return fail("Enter valid whole numbers for the quantities.");
    }
    if (received > expected) {
      return fail("Quantity received cannot exceed quantity expected.");
    }
    if (damaged > received) {
      return fail("Damaged quantity cannot exceed quantity received.");
    }

    runAction(
      () =>
        deliveryService.recordGoodsReceived(selectedDelivery.id, {
          quantity_received: received,
          quantity_damaged: damaged,
        }),
      "Goods received details recorded successfully."
    );
  };

  const submitAdjustment = (event) => {
    event.preventDefault();

    const quantity = Number(adjustmentForm.quantity);

    if (!Number.isInteger(quantity) || quantity <= 0) {
      return fail("Enter a valid adjustment quantity.");
    }

    const payload = {
      type: adjustmentForm.type,
      quantity,
      notes: adjustmentForm.notes.trim() || undefined,
    };

    if (adjustmentForm.type.startsWith("refund")) {
      const memberRefundAmount = Number(adjustmentForm.member_refund_amount);

      if (!isPositive(memberRefundAmount)) {
        return fail("Enter a valid amount to refund to the member.");
      }

      payload.member_refund_amount = memberRefundAmount;
    }

    runAction(
      () => deliveryService.recordAdjustment(selectedDelivery.id, payload),
      "Delivery adjustment recorded successfully."
    );
  };

  const submitRefund = (event) => {
    event.preventDefault();

    const amount = Number(refundForm.amount);

    if (!isPositive(amount)) return fail("Enter a valid refund amount.");
    if (!refundForm.payment_date) return fail("Select the refund payment date.");

    runAction(
      () =>
        deliveryService.recordMemberRefund(selectedDelivery.id, refundAdjustment.id, {
          amount,
          method: refundForm.method,
          payment_date: refundForm.payment_date,
          reference: refundForm.reference.trim() || undefined,
          notes: refundForm.notes.trim() || undefined,
        }),
      "Member refund recorded successfully."
    );
  };

  const submitFee = (event) => {
    event.preventDefault();

    const deliveryFee = Number(feeForm.delivery_fee);

    if (!Number.isFinite(deliveryFee) || deliveryFee < 0) {
      return fail("Enter a valid delivery fee.");
    }

    runAction(
      () =>
        deliveryService.updateDeliveryFee(selectedDelivery.id, {
          delivery_fee: deliveryFee,
        }),
      "Delivery fee updated successfully."
    );
  };

  const submitFeeConfirmation = (event) => {
    event.preventDefault();

    runAction(
      () => deliveryService.confirmDeliveryFee(selectedDelivery.id, {}),
      "Payment confirmed and the member has been notified."
    );
  };

  const submitAgent = (event) => {
    event.preventDefault();

    if (!selectedAgent) return fail("Select a delivery agent.");

    runAction(
      () =>
        deliveryService.assignDeliveryAgent(selectedDelivery.id, {
          agent_id: Number(selectedAgent),
        }),
      "Delivery agent assigned successfully."
    );
  };

  const submitReadyForPickup = (event) => {
    event.preventDefault();

    runAction(
      () =>
        deliveryService.updateDeliveryStatus(selectedDelivery.id, {
          status: "ready",
        }),
      "Marked ready for pickup."
    );
  };

  const submitResolution = (event) => {
    event.preventDefault();

    const note = resolveForm.note.trim();
    if (note.length < 5) return fail("Describe how the issue was resolved.");

    runAction(
      () =>
        deliveryService.resolveIssue(selectedDelivery.id, {
          outcome: resolveForm.outcome,
          note,
        }),
      "Issue resolved and the customer has been notified."
    );
  };

  const isFinished = ["completed", "cancelled"].includes(selectedDelivery?.status);

  const canRecordGoods =
    selectedDelivery?.status === "pending" &&
    !(
      Number(selectedDelivery.quantity_received || 0) > 0 ||
      Number(selectedDelivery.quantity_damaged || 0) > 0 ||
      Number(selectedDelivery.quantity_missing || 0) > 0
    );
  const canAdjust = selectedDelivery?.status === "pending";
  const canManageFee = !isFinished && selectedDelivery?.status !== "issue_reported";
  const isPending = selectedDelivery?.status === "pending";
  // A pickup with nothing to pay is the one status Admin still sets by hand.
  const canReadyFreePickup =
    isPending &&
    selectedDelivery?.method === "pickup" &&
    selectedDelivery?.fee_status === "none";
  // Confirmed before this workflow, but never moved on.
  const needsDispatch = isPending && Boolean(selectedDelivery?.fee_confirmed_at);

  const usableQuantity =
    Number(selectedDelivery?.quantity_received || 0) -
    Number(selectedDelivery?.quantity_damaged || 0) +
    (selectedDelivery?.adjustments || [])
      .filter(isReplacementType)
      .reduce((total, item) => total + Number(item.quantity || 0), 0);

  // Why a verified payment cannot be confirmed yet, if anything.
  const confirmBlocker =
    selectedDelivery?.status !== "pending"
      ? ""
      : !selectedDelivery.method_chosen
        ? "The member has not chosen pickup or delivery yet."
        : usableQuantity !== Number(selectedDelivery.quantity_expected)
          ? "Record all the goods as received before confirming."
          : "";

  const renderActionModal = () => {
    if (!actionModal || !selectedDelivery) return null;

    const delivery = selectedDelivery;
    const subtitle = `Delivery #${delivery.id}`;
    const common = {
      onClose: closeActionModal,
      loading: actionLoading,
      product: productOf(delivery),
      subtitle,
    };

    if (actionModal === "goods") {
      return (
        <FormModal
          {...common}
          title="Record goods received"
          onSubmit={submitGoodsReceived}
          label="Record goods received"
          loadingLabel="Saving..."
        >
          <AmountCard
            label="Expected quantity"
            value={`${delivery.quantity_expected || 0} units`}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Quantity received"
              type="number"
              min="0"
              max={delivery.quantity_expected}
              required
              {...bind(goodsForm, setGoodsForm, "quantity_received")}
            />
            <Field
              label="Quantity damaged"
              type="number"
              min="0"
              required
              {...bind(goodsForm, setGoodsForm, "quantity_damaged")}
            />
          </div>

          <p className="text-xs text-text-muted">
            Missing quantity will be calculated automatically by the system.
          </p>
        </FormModal>
      );
    }

    if (actionModal === "adjustment") {
      const isRefund = adjustmentForm.type.startsWith("refund");
      const set = (key) => bind(adjustmentForm, setAdjustmentForm, key);

      return (
        <FormModal
          {...common}
          title="Record delivery adjustment"
          subtitle="Record replacements or refunds for damaged or missing items."
          onSubmit={submitAdjustment}
          label="Save adjustment"
          loadingLabel="Saving..."
        >
          <Field label="Adjustment type" as="select" {...set("type")}>
            {adjustmentTypes.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Field>

          <Field
            label="Quantity"
            type="number"
            min="1"
            step="1"
            required
            {...set("quantity")}
          />

          {isRefund && (
            <Field
              label="Member refund amount (₦)"
              type="number"
              min="0.01"
              step="0.01"
              required
              {...set("member_refund_amount")}
            />
          )}

          <Field
            label="Notes (optional)"
            as="textarea"
            rows={3}
            placeholder="Additional details..."
            {...set("notes")}
          />
        </FormModal>
      );
    }

    if (actionModal === "refund" && refundAdjustment) {
      const set = (key) => bind(refundForm, setRefundForm, key);

      return (
        <FormModal
          {...common}
          title="Record member refund"
          subtitle={`Adjustment #${refundAdjustment.id}`}
          onSubmit={submitRefund}
          label="Record refund"
          loadingLabel="Saving..."
        >
          <AmountCard
            label="Approved member refund"
            value={formatMoney(refundAdjustment.member_refund_amount)}
            hint="Refunds above the approved amount will be rejected."
          />

          <Field
            label="Amount refunded (₦)"
            type="number"
            min="0.01"
            step="0.01"
            required
            {...set("amount")}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Payment method" as="select" {...set("method")}>
              <option value="bank_transfer">Bank transfer</option>
              <option value="cash">Cash</option>
              <option value="pos">POS</option>
              <option value="other">Other</option>
            </Field>

            <Field label="Payment date" type="date" required {...set("payment_date")} />
          </div>

          <Field label="Payment reference (optional)" {...set("reference")} />
          <Field label="Notes (optional)" as="textarea" rows={3} {...set("notes")} />
        </FormModal>
      );
    }

    if (actionModal === "fee") {
      return (
        <FormModal
          {...common}
          title="Update delivery fee"
          onSubmit={submitFee}
          label="Save delivery fee"
          loadingLabel="Saving..."
        >
          <Field
            label="Delivery fee (₦)"
            type="number"
            min="0"
            step="0.01"
            required
            {...bind(feeForm, setFeeForm, "delivery_fee")}
          />

          <p className="text-xs text-text-muted">
            A paid delivery fee cannot be changed. Setting the fee to zero will
            mark the fee status as none.
          </p>
        </FormModal>
      );
    }

    if (actionModal === "confirmFee") {
      return (
        <FormModal
          {...common}
          title="Confirm delivery fee payment"
          subtitle="Paystack has verified this payment."
          onSubmit={submitFeeConfirmation}
          label={
            delivery.method === "pickup"
              ? "Confirm and mark ready"
              : "Confirm and send out"
          }
          loadingLabel="Confirming..."
        >
          <AmountCard
            label="Verified delivery fee"
            value={formatMoney(delivery.delivery_fee)}
            hint={`${delivery.fee_reference} · ${formatDateTime(delivery.fee_paid_at)}`}
          />
          <p className="text-sm text-text-muted">
            {delivery.method === "pickup"
              ? "The member will be told the order is ready and given the pickup address."
              : "This moves the order to Out for delivery and tells the member to expect it within 1–2 days."}
          </p>
        </FormModal>
      );
    }

    if (actionModal === "agent") {
      return (
        <FormModal
          {...common}
          title="Assign delivery agent"
          onSubmit={submitAgent}
          disabled={agents.length === 0}
          label="Assign agent"
          loadingLabel="Assigning..."
        >
          <Field
            label="Select delivery agent"
            as="select"
            required
            value={selectedAgent}
            onChange={(event) => setSelectedAgent(event.target.value)}
          >
            <option value="">Choose an agent</option>
            {agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.full_name} ({agent.email})
              </option>
            ))}
          </Field>

          {agents.length === 0 && (
            <p className="text-sm text-amber-700">
              No active delivery agents were found. Add or activate a user with
              the Delivery Agent role first.
            </p>
          )}
        </FormModal>
      );
    }

    if (actionModal === "ready") {
      return (
        <FormModal
          {...common}
          title="Mark ready for pickup"
          onSubmit={submitReadyForPickup}
          disabled={Boolean(confirmBlocker)}
          label="Mark ready for pickup"
          loadingLabel="Saving..."
        >
          <p className="text-sm text-text-muted">
            {confirmBlocker ||
              "The member will be notified with the pickup address."}
          </p>
        </FormModal>
      );
    }

    if (actionModal === "resolve") {
      const set = (key) => bind(resolveForm, setResolveForm, key);

      return (
        <FormModal
          {...common}
          title="Resolve delivery issue"
          onSubmit={submitResolution}
          label="Resolve issue"
          loadingLabel="Saving..."
        >
          <p className="whitespace-pre-line break-words rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {lastIssue(delivery)?.description}
          </p>
          <Field label="Outcome" as="select" {...set("outcome")}>
            <option value="retry">
              {delivery.method === "pickup"
                ? "Ready to collect again, customer confirms"
                : "Sending again, customer confirms"}
            </option>
            <option value="completed">Sorted out, mark completed</option>
          </Field>
          <Field
            label="What was done (the customer will see this)"
            as="textarea"
            rows={3}
            required
            minLength={5}
            maxLength={500}
            {...set("note")}
          />
        </FormModal>
      );
    }

    return null;
  };

  const renderDetailsModal = () => {
    if (!selectedDelivery) return null;

    const delivery = selectedDelivery;
    const member = delivery.groupMember || {};
    const group = member.group || {};
    const order = delivery.order || {};
    const product = productOf(delivery);
    const adjustments = delivery.adjustments || [];
    const assignedAgent =
      delivery.agent ||
      agents.find((item) => Number(item.id) === Number(delivery.agent_id));
    const units = (value) => `${value || 0} units`;

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-5"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeDetails();
        }}
      >
        <div className="my-auto flex max-h-[95vh] w-full max-w-5xl animate-fade-up flex-col overflow-hidden rounded-3xl border border-line bg-cream shadow-2xl">
          {/* shrink-0 keeps the header, tabs and footer from being squeezed */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <ProductThumb product={product} size="h-12 w-12" />
              <div className="min-w-0">
                <h2 className="truncate text-lg font-extrabold text-text">
                  Delivery #{delivery.id}
                </h2>
                <p className="mt-0.5 truncate text-xs text-text-muted">
                  {product.name} · {group.name || "Purchasing group"} ·{" "}
                  {member.full_name || "Member"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={closeDetails}
              className="shrink-0 rounded-lg p-2 text-text-muted transition hover:bg-blush hover:text-primary"
              aria-label="Close details"
            >
              <X size={20} />
            </button>
          </div>

          <div className="flex shrink-0 gap-6 overflow-x-auto border-b border-line px-5 sm:px-6">
            {[
              ["overview", "Overview"],
              ["adjustments", `Adjustments (${adjustments.length})`],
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
            {detailLoading ? (
              <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-text-muted">
                <Loader2 size={20} className="animate-spin" />
                Loading delivery details...
              </div>
            ) : activeTab === "overview" ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4">
                  <div>
                    <p className="text-sm font-semibold text-text-muted">
                      Delivery status
                    </p>
                    <div className="mt-2">
                      <StatusBadge delivery={delivery} />
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-sm font-semibold text-text-muted">Method</p>
                    <p className="mt-1 text-lg font-extrabold text-primary-dark">
                      {titleCase(delivery.method) || "Not selected"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4 rounded-2xl border border-line bg-white p-4">
                  <ProductThumb product={product} size="h-16 w-16" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                      Product
                    </p>
                    <p className="mt-1 break-words text-sm font-bold text-text">
                      {product.name}
                    </p>
                  </div>
                </div>

                {(delivery.issue_history?.length > 0 ||
                  delivery.status === "completed") && (
                  <Section icon={AlertTriangle} title="Receipt and issues">
                    {delivery.status === "completed" && (
                      <Rows
                        items={[
                          [
                            "Receipt confirmed by",
                            delivery.receiptConfirmedBy?.full_name ||
                              "Not confirmed by the customer",
                          ],
                          ["Confirmed at", formatDateTime(delivery.received_confirmed_at)],
                        ]}
                      />
                    )}

                    {[...(delivery.issue_history || [])].reverse().map((issue) => (
                      <div key={issue.reported_at} className="mt-3 rounded-xl border border-line bg-cream p-3 text-sm">
                        <p className="whitespace-pre-line break-words font-semibold text-text">
                          {issue.description}
                        </p>
                        <p className="mt-1 text-xs text-text-muted">
                          Reported by {issue.reported_by_name || "customer"} ·{" "}
                          {formatDateTime(issue.reported_at)}
                        </p>
                        {issue.resolved_at ? (
                          <p className="mt-2 break-words text-green-800">
                            Resolved by {issue.resolved_by_name || "an admin"},{" "}
                            {formatDateTime(issue.resolved_at)} (
                            {{ retry: "sent back to customer", cancelled: "order cancelled" }[issue.outcome] ||
                              "marked completed"}
                            ): {issue.resolution}
                          </p>
                        ) : (
                          <p className="mt-2 font-bold text-red-700">Not resolved yet</p>
                        )}
                      </div>
                    ))}

                    {delivery.status === "issue_reported" && (
                      <button
                        type="button"
                        className={`${inlinePrimary} mt-4`}
                        disabled={detailLoading}
                        onClick={() => openAction("resolve")}
                      >
                        <CheckCircle2 size={16} />
                        Resolve issue
                      </button>
                    )}
                  </Section>
                )}

                <div className="grid gap-5 lg:grid-cols-2">
                  <Section icon={Package} title="Delivery information">
                    <Rows
                      items={[
                        ["Delivery ID", `#${delivery.id}`],
                        ["Created", formatDateTime(delivery.createdAt)],
                        ["Completed", formatDateTime(delivery.completed_at)],
                        ["Delivery address", delivery.delivery_address],
                        ["Recipient phone", delivery.recipient_phone],
                      ]}
                    />
                  </Section>

                  <Section icon={User} title="Member and group">
                    <Rows
                      items={[
                        ["Member", member.full_name],
                        ["Role", roleOf(delivery)],
                        ["Member phone", member.phone],
                        ["Group", group.name],
                        ["Member quantity", units(member.quantity)],
                        ["Amount due", formatMoney(member.amount_due)],
                        ["Order", order.reference || (order.id ? `#${order.id}` : "—")],
                      ]}
                    />
                  </Section>

                  <Section icon={ClipboardCheck} title="Goods received">
                    <Rows
                      items={[
                        ["Expected", units(delivery.quantity_expected)],
                        ["Received", units(delivery.quantity_received)],
                        ["Damaged", units(delivery.quantity_damaged)],
                        ["Missing", units(delivery.quantity_missing)],
                        ["Usable / accounted for", `${usableQuantity} units`],
                        ["Shortfall resolution", titleCase(delivery.shortfall_resolution)],
                      ]}
                    />

                    {canAdjust && (
                      <button
                        type="button"
                        className={`${inlineSecondary} mt-4 w-full`}
                        onClick={() => openAction("adjustment")}
                      >
                        <Plus size={16} />
                        Record adjustment
                      </button>
                    )}
                  </Section>

                  <Section icon={CreditCard} title="Delivery fee">
                    <Rows
                      items={[
                        ["Fee", formatMoney(delivery.delivery_fee)],
                        ["Method", titleCase(delivery.method)],
                        ["Payment status", <FeeBadge delivery={delivery} />],
                        [
                          "Paystack verification",
                          isVerified(delivery) ? "Verified" : "Not verified",
                        ],
                        ["Payment reference", delivery.fee_reference],
                        ["Paid at", formatDateTime(delivery.fee_paid_at)],
                        ["Confirmed by", delivery.feeConfirmedBy?.full_name],
                        ["Confirmed at", formatDateTime(delivery.fee_confirmed_at)],
                      ]}
                    />

                    {(delivery.feePayments || [])
                      .filter((payment) => payment.status === "unapplied")
                      .map((payment) => (
                        <p key={payment.id} className="mt-3 break-words rounded-xl bg-red-50 p-3 text-sm text-red-700">
                          Money received but not applied: {formatMoney(payment.amount)},{" "}
                          {payment.reference}. {payment.problem} Check it in Paystack.
                        </p>
                      ))}

                    {feeStage(delivery) === "to_confirm" && !isFinished && confirmBlocker && (
                      <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
                        {confirmBlocker}
                      </p>
                    )}

                    <div className="mt-4 flex flex-wrap gap-2">
                      {canManageFee && delivery.fee_status !== "paid" && (
                        <button
                          type="button"
                          className={inlineSecondary}
                          onClick={() => openAction("fee")}
                        >
                          <Banknote size={16} />
                          Update fee
                        </button>
                      )}

                      {feeStage(delivery) === "to_confirm" && !isFinished && (
                        <button
                          type="button"
                          className={inlinePrimary}
                          disabled={detailLoading || Boolean(confirmBlocker)}
                          onClick={() => openAction("confirmFee")}
                        >
                          <CheckCircle2 size={16} />
                          Confirm payment
                        </button>
                      )}
                    </div>
                  </Section>

                  <Section icon={Truck} title="Delivery agent" className="lg:col-span-2">
                    <Rows
                      items={[
                        ["Delivery method", titleCase(delivery.method)],
                        [
                          "Assigned agent",
                          assignedAgent?.full_name ||
                            (delivery.agent_id
                              ? `Agent ID: ${delivery.agent_id}`
                              : "No agent assigned yet"),
                        ],
                        ["Agent email", assignedAgent?.email || "—"],
                        ["Agent phone", assignedAgent?.phone || "—"],
                      ]}
                    />

                    {delivery.method === "delivery" && !isFinished && (
                      <button
                        type="button"
                        className={`${inlinePrimary} mt-4`}
                        onClick={() => openAction("agent")}
                      >
                        <UserCheck size={16} />
                        {delivery.agent_id
                          ? "Change delivery agent"
                          : "Assign delivery agent"}
                      </button>
                    )}

                    {delivery.method === "pickup" && !isFinished && (
                      <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
                        This delivery is currently set for pickup. An agent can
                        only be assigned when the delivery method is home
                        delivery.
                      </p>
                    )}

                    {isFinished && (
                      <p className="mt-3 text-sm text-text-muted">
                        Agent assignment is unavailable because this delivery is{" "}
                        {delivery.status}.
                      </p>
                    )}
                  </Section>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {canAdjust && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      className={inlinePrimary}
                      onClick={() => openAction("adjustment")}
                    >
                      <Plus size={16} />
                      Add adjustment
                    </button>
                  </div>
                )}

                {adjustments.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line bg-white py-12 text-center">
                    <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary">
                      <AlertTriangle size={26} />
                    </span>
                    <p className="mt-3 font-bold text-text">No adjustments recorded</p>
                    <p className="mt-1 text-sm text-text-muted">
                      Replacements and refunds will appear here.
                    </p>
                  </div>
                ) : (
                  adjustments.map((adjustment) => (
                    <div
                      key={adjustment.id}
                      className="rounded-2xl border border-line bg-white p-5"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex items-center gap-3">
                          <ProductThumb product={product} />
                          <div>
                            <h4 className="font-extrabold text-text">
                              {titleCase(adjustment.type || "Adjustment")}
                            </h4>
                            <p className="mt-1 text-sm text-text-muted">
                              {product.name} · {adjustment.quantity} unit(s) ·
                              Recorded {formatDate(adjustment.createdAt)}
                            </p>
                          </div>
                        </div>

                        <span className="w-fit rounded-full bg-blush px-3 py-1 text-xs font-bold text-primary-dark">
                          Adjustment #{adjustment.id}
                        </span>
                      </div>

                      <div className="mt-3 grid gap-x-6 sm:grid-cols-2">
                        <Rows
                          items={[
                            [
                              "Approved member refund",
                              isRefundType(adjustment)
                                ? formatMoney(adjustment.member_refund_amount)
                                : "—",
                            ],
                            ["Recorded by", adjustment.recordedBy?.full_name],
                          ]}
                        />
                      </div>

                      {adjustment.notes && (
                        <p className="mt-3 rounded-xl border border-line bg-cream p-3 text-sm text-text-muted">
                          {adjustment.notes}
                        </p>
                      )}

                      {isRefundType(adjustment) &&
                        Number(adjustment.member_refund_amount) > 0 && (
                          <button
                            type="button"
                            className={`${inlineSecondary} mt-4`}
                            onClick={() => openRefundModal(adjustment)}
                          >
                            <Banknote size={16} />
                            Record member refund
                          </button>
                        )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-col-reverse gap-3 border-t border-line px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <button type="button" onClick={closeDetails} className={buttonSecondary}>
              Close
            </button>

            {canRecordGoods && (
              <button
                type="button"
                onClick={() => openAction("goods")}
                disabled={detailLoading}
                className={buttonSecondary}
              >
                <ClipboardCheck size={16} />
                Record goods
              </button>
            )}

            {canReadyFreePickup && (
              <button
                type="button"
                onClick={() => openAction("ready")}
                disabled={detailLoading}
                className={buttonPrimary}
              >
                <ArrowRight size={16} />
                Mark ready for pickup
              </button>
            )}

            {needsDispatch && (
              <button
                type="button"
                onClick={() => openAction("confirmFee")}
                disabled={detailLoading || Boolean(confirmBlocker)}
                className={buttonPrimary}
              >
                <ArrowRight size={16} />
                {delivery.method === "pickup" ? "Mark ready for pickup" : "Send out for delivery"}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const columns = [
    {
      key: "delivery",
      label: "Delivery",
      render: (row) => (
        <div className="text-left">
          <p className="font-bold">#{row.id}</p>
          <p className={`mt-0.5 text-xs ${mutedCell}`}>{formatDate(row.createdAt)}</p>
        </div>
      ),
    },
    {
      key: "member",
      label: "Member",
      render: (row) => (
        <PersonCell
          person={{
            full_name: row.groupMember?.full_name,
            profile_picture_url: row.groupMember?.user?.profile_picture_url,
          }}
          subtitle={row.groupMember?.phone || "—"}
          details={[
            ["Role", roleOf(row)],
            ["Phone", row.groupMember?.phone || "Not provided"],
            ["Group", row.groupMember?.group?.name],
            ["Units", row.groupMember?.quantity],
            ["Delivery address", row.delivery_address],
            ["Account", row.groupMember?.user_id ? "Registered" : "No account"],
          ]}
        />
      ),
    },
    {
      key: "group",
      label: "Product / group",
      render: (row) => {
        const product = productOf(row);

        return (
          <div className="flex items-center gap-3 text-left">
            <ProductThumb product={product} />
            <div className="min-w-0">
              <p className="max-w-xs truncate font-bold">{product.name}</p>
              <p className={`mt-0.5 max-w-xs truncate text-xs ${mutedCell}`}>
                {row.groupMember?.group?.name || "—"} ·{" "}
                {row.order?.reference || `Order #${row.order?.id || "—"}`}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: "method",
      label: "Method",
      render: (row) => (
        <span className={mutedCell}>{titleCase(row.method) || "Not selected"}</span>
      ),
    },
    {
      key: "quantity",
      label: "Received / expected",
      render: (row) => (
        <span className="font-bold">
          {row.quantity_received || 0} / {row.quantity_expected || 0}
        </span>
      ),
    },
    {
      key: "fee",
      label: "Delivery fee",
      render: (row) => (
        <div className="text-left">
          <p className="font-bold">{formatMoney(row.delivery_fee)}</p>
          <div className="mt-1">
            <FeeBadge delivery={row} />
          </div>
          {row.fee_reference && (
            <p className={`mt-1 text-xs ${mutedCell}`}>
              {row.fee_reference}
              <br />
              {formatDateTime(row.fee_paid_at)}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (row) => <StatusBadge delivery={row} />,
    },
    {
      key: "actions",
      label: "Action",
      headerClassName: "text-right",
      cellClassName: "text-right",
      render: (row) => (
        <button
          type="button"
          title="View delivery"
          aria-label="View delivery"
          onClick={(event) => {
            event.stopPropagation();
            openDetails(row);
          }}
          className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-stone-100 group-hover/row:text-white group-hover/row:hover:bg-white/20"
        >
          <Eye size={19} />
        </button>
      ),
    },
  ];

  const pick = (key) => columns.find((column) => column.key === key);
  const issueColumns = [
    pick("member"),
    pick("group"),
    pick("method"),
    {
      key: "issue",
      label: "Reported issue",
      render: (row) => (
        <div className="max-w-xs text-left">
          <p className="line-clamp-2 whitespace-normal break-words font-bold">
            {lastIssue(row)?.description}
          </p>
          <p className={`mt-0.5 text-xs ${mutedCell}`}>
            {formatDateTime(lastIssue(row)?.reported_at)}
          </p>
        </div>
      ),
    },
    {
      key: "resolution",
      label: "Resolution",
      render: (row) =>
        lastIssue(row)?.resolved_at ? (
          <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-700">
            Resolved
          </span>
        ) : (
          <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
            Open
          </span>
        ),
    },
    pick("actions"),
  ];
  const onIssueTab = statusFilter === "issue_reported";

  const emptyMessage = (
    <div className="flex flex-col items-center gap-2">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary">
        <Truck size={26} />
      </span>
      <p className="font-bold text-text">
        {onIssueTab ? `No ${issueView} issues` : "No deliveries found"}
      </p>
      <p className="max-w-sm text-sm text-text-muted">
        {search
          ? "Try another search term."
          : onIssueTab
            ? "Customer reports appear here."
            : "Deliveries will appear here when they are created."}
      </p>
    </div>
  );

  const statCards = [
    ["Total Deliveries", stats.total, "Matching the selected filters", Package],
    ["Awaiting Payment", stats.pending, "On this page", Clock],
    ["In Progress", stats.active, "Ready or out for delivery", Truck],
    ["Completed", stats.completed, "On this page", CheckCircle2],
  ];

  const pageButtonClass =
    "flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-blush hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-text sm:text-3xl">Deliveries</h1>
        <p className="mt-1 text-sm text-text-muted">
          Monitor deliveries, goods received, adjustments, fees and delivery agents.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map(([label, value, description, icon]) => (
          <StatCard
            key={label}
            label={label}
            value={loading ? "..." : value}
            description={description}
            icon={icon}
          />
        ))}
      </div>

      <section className="space-y-5 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6">
        {/* Status tabs */}
        <div className="flex gap-6 overflow-x-auto border-b border-line">
          {statusTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-semibold transition-colors ${
                statusFilter === tab.value
                  ? "border-primary-dark text-primary-dark"
                  : "border-transparent text-text-muted hover:text-primary"
              }`}
            >
              {tab.label}
              {tab.value === "issue_reported" && openIssues > 0 && (
                <span className="ml-2 rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
                  {openIssues}
                </span>
              )}
            </button>
          ))}
        </div>

        {onIssueTab && (
          <div className="flex gap-2">
            {[
              ["open", "Open"],
              ["resolved", "Resolved"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={issueView === value}
                onClick={() => setIssueView(value)}
                className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
                  issueView === value
                    ? "border-primary-dark bg-primary-dark text-white"
                    : "border-line bg-white text-text-muted hover:text-primary"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* Search and method filter */}
        <div className="grid gap-3 md:grid-cols-[1fr_180px_250px]">
          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search current page by member, product, group or address..."
              className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-primary"
            />
          </div>

          <select
            value={methodFilter}
            onChange={(event) => setMethodFilter(event.target.value)}
            className="rounded-xl border border-line bg-white px-3 py-3 text-sm outline-none focus:border-primary"
          >
            <option value="all">All methods</option>
            <option value="pickup">Pickup</option>
            <option value="delivery">Delivery</option>
          </select>

          <select
            value={feeFilter}
            onChange={(event) => setFeeFilter(event.target.value)}
            aria-label="Delivery fee payment status"
            className="rounded-xl border border-line bg-white px-3 py-3 text-sm outline-none focus:border-primary"
          >
            {feeFilters.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <Table
          columns={onIssueTab ? issueColumns : columns}
          data={filteredDeliveries}
          loading={loading}
          emptyMessage={emptyMessage}
          onRowClick={openDetails}
        />

        {/* Pagination */}
        {!loading && deliveries.length > 0 && (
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
                className={pageButtonClass}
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
                className={pageButtonClass}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        )}
      </section>

      {renderDetailsModal()}
      {renderActionModal()}
    </div>
  );
}
