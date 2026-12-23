import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Plus,
  Search,
  Users,
  Package,
  Layers,
  CheckCircle2,
  AlertCircle,
  Image as ImageIcon,
  X,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Eye,
  Ban,
} from "lucide-react";

import purchasingGroupService from "../../services/purchasingGroupService";
import productService from "../../services/productService";
import reviewService from "../../services/reviewService";
import memberService from "../../services/memberService";
import { useToast } from "../../context/ToastContext";
import Table from "../../components/ui/Table";
import PersonCell from "../../components/common/PersonCell";
import Dropdown from "../../components/ui/Dropdown";
import GroupRequests from "../../components/admin/GroupRequests";

const PAGE_SIZE = 8;

const emptyForm = {
  name: "",
  description: "",
  product_id: "",
  bulk_price: "",
  target_quantity: "",
  max_units_per_member: "1",
  contribution_mode: "flexible",
  withdrawals_allowed: true,
  replacement_period_days: "7",
  payment_deadline: "",
};

const statusTabs = [
  { value: "all", label: "All groups" },
  { value: "open", label: "Open" },
  { value: "ordered", label: "Ordered" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "attention", label: "Needs attention" },
];

const statusStyles = {
  open: "bg-green-50 text-green-700",
  ordered: "bg-blue-50 text-blue-700",
  completed: "bg-purple-50 text-purple-700",
  cancelled: "bg-red-50 text-red-700",
  active: "bg-green-50 text-green-700",
  withdrawing: "bg-amber-50 text-amber-700",
  withdrawn: "bg-gray-100 text-gray-600",
  confirmed: "bg-green-50 text-green-700",
  pending: "bg-amber-50 text-amber-700",
  rejected: "bg-red-50 text-red-700",
};

const mutedCell =
  "text-text-muted transition-colors group-hover/row:text-white/80";

const inputClass =
  "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary";

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));

const formatDate = (date) => {
  if (!date) return "Not set";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "Not set";

  return parsed.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const getGroupId = (group) => group?.id ?? group?.group_id;

const getProductName = (group) =>
  group?.product?.name ||
  group?.product_name ||
  group?.product?.title ||
  "Product unavailable";

const getProductImage = (group) =>
  group?.product?.image_url ||
  group?.product_image_url ||
  group?.image_url ||
  "";

const getGroupStatus = (group) =>
  String(group?.status || "pending").toLowerCase();

function StatusBadge({ status }) {
  const value = String(status || "unknown").toLowerCase();

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold capitalize ${
        statusStyles[value] || "bg-gray-100 text-gray-700"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {value.replace(/_/g, " ")}
    </span>
  );
}

// Same stat card as the Users page and admin dashboard.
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

// Compact card used inside the details modal.
function SummaryCard({ label, value, description, icon: Icon }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-dark text-white">
        <Icon size={20} />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-text-muted">{label}</p>
        <p className="text-xl font-extrabold leading-tight text-text">
          {value}
        </p>
        <p className="truncate text-xs text-text-muted">{description}</p>
      </div>
    </div>
  );
}

function InfoItem({ label, children }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold text-text">{children}</p>
    </div>
  );
}

function ProductThumb({ group, size = "h-11 w-11" }) {
  const image = getProductImage(group);

  return image ? (
    <img
      src={image}
      alt={getProductName(group)}
      className={`${size} shrink-0 rounded-xl border border-line object-cover`}
    />
  ) : (
    <span
      className={`${size} flex shrink-0 items-center justify-center rounded-xl bg-blush text-primary transition-colors group-hover/row:bg-white/20 group-hover/row:text-white`}
    >
      <ImageIcon size={19} />
    </span>
  );
}

export default function PurchasingGroups() {
  const { showToast } = useToast();

  const [groups, setGroups] = useState([]);
  const [attention, setAttention] = useState(new Set());
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [cancelReason, setCancelReason] = useState("");

  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [detailsTab, setDetailsTab] = useState("overview");

  const [groupDetails, setGroupDetails] = useState(null);
  const [groupMembers, setGroupMembers] = useState([]);
  // Profile photos for the open group: by membership id, plus the leader's.
  const [photos, setPhotos] = useState({ members: {}, leader: null });
  const openGroupRef = useRef(null);
  const [memberSummary, setMemberSummary] = useState(null);
  const [groupContributions, setGroupContributions] = useState([]);

  const [detailsLoading, setDetailsLoading] = useState(false);
  const [membersLoading, setMembersLoading] = useState(false);
  const [paymentsLoading, setPaymentsLoading] = useState(false);

  const [paymentFilter, setPaymentFilter] = useState("all");

  const [form, setForm] = useState(emptyForm);
  const [formErrors, setFormErrors] = useState({});

  const loadGroups = useCallback(async () => {
    setLoading(true);

    try {
      const response = await purchasingGroupService.getGroups({
        page: 1,
        limit: 100,
      });

      const data = response?.data;

      const groupList = Array.isArray(data)
        ? data
        : data?.groups || data?.rows || data?.items || [];

      setGroups(groupList);
    } catch (error) {
      showToast(
        error.response?.data?.message || "Unable to load purchasing groups.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const loadProducts = useCallback(async () => {
    setProductsLoading(true);

    try {
      const response = await productService.getProducts({
        page: 1,
        limit: 100,
        status: "active",
      });

      const data = response?.data;

      const productList = Array.isArray(data)
        ? data
        : data?.products || data?.rows || [];

      setProducts(productList);
    } catch (error) {
      showToast(
        error.response?.data?.message || "Unable to load products.",
        "error"
      );
    } finally {
      setProductsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadGroups();
    loadProducts();

    // Groups waiting for a review or an extension decision.
    Promise.all([reviewService.getPendingReviews(), reviewService.getExtensions()])
      .then(([reviews, extensions]) =>
        setAttention(
          new Set([
            ...(reviews.data?.groups || []).map((group) => Number(group.id)),
            ...(extensions.data?.requests || []).map((request) => Number(request.group_id)),
          ])
        )
      )
      .catch(() => {});
  }, [loadGroups, loadProducts]);

  const counts = useMemo(() => {
    const result = {
      all: groups.length,
      open: 0,
      ordered: 0,
      completed: 0,
      cancelled: 0,
      attention: attention.size,
    };

    groups.forEach((group) => {
      const status = getGroupStatus(group);
      if (status in result) result[status] += 1;
    });

    return result;
  }, [groups, attention]);

  const filteredGroups = useMemo(() => {
    const query = search.trim().toLowerCase();

    return groups.filter((group) => {
      const matchesSearch =
        !query ||
        String(group.name || "").toLowerCase().includes(query) ||
        getProductName(group).toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "attention"
          ? attention.has(Number(getGroupId(group)))
          : getGroupStatus(group) === statusFilter);

      return matchesSearch && matchesStatus;
    });
  }, [groups, search, statusFilter, attention]);

  const totalPages = Math.max(1, Math.ceil(filteredGroups.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const paginatedGroups = filteredGroups.slice(
    pageStart,
    pageStart + PAGE_SIZE
  );

  /* ---------- Create group ---------- */

  const updateForm = (event) => {
    const { name, value, type, checked } = event.target;

    setForm((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));

    setFormErrors((current) => ({
      ...current,
      [name]: "",
    }));
  };

  const openCreateModal = () => {
    setForm(emptyForm);
    setFormErrors({});
    setShowCreateModal(true);
  };

  const closeCreateModal = () => {
    if (submitting) return;

    setShowCreateModal(false);
    setForm(emptyForm);
    setFormErrors({});
  };

  const validateForm = () => {
    const errors = {};

    if (!form.name.trim()) {
      errors.name = "Enter a group name.";
    }

    if (!form.product_id) {
      errors.product_id = "Select a product.";
    }

    if (!form.bulk_price || Number(form.bulk_price) <= 0) {
      errors.bulk_price = "Enter a valid bulk price.";
    }

    if (
      !form.target_quantity ||
      !Number.isInteger(Number(form.target_quantity)) ||
      Number(form.target_quantity) < 1
    ) {
      errors.target_quantity = "Enter a valid target quantity.";
    }

    if (
      !form.max_units_per_member ||
      !Number.isInteger(Number(form.max_units_per_member)) ||
      Number(form.max_units_per_member) < 1
    ) {
      errors.max_units_per_member = "Enter a valid maximum quantity.";
    }

    if (Number(form.max_units_per_member) > Number(form.target_quantity)) {
      errors.max_units_per_member =
        "Maximum units cannot exceed the target quantity.";
    }

    if (
      !form.replacement_period_days ||
      Number(form.replacement_period_days) < 1
    ) {
      errors.replacement_period_days = "Enter a valid replacement period.";
    }

    if (!form.payment_deadline) {
      errors.payment_deadline = "Choose a payment deadline.";
    }

    setFormErrors(errors);

    return Object.keys(errors).length === 0;
  };

  const handleCreateGroup = async (event) => {
    event.preventDefault();

    if (!validateForm()) return;

    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      product_id: Number(form.product_id),
      bulk_price: Number(form.bulk_price),
      target_quantity: Number(form.target_quantity),
      max_units_per_member: Number(form.max_units_per_member),
      contribution_mode: "flexible",
      withdrawals_allowed: form.withdrawals_allowed,
      replacement_period_days: Number(form.replacement_period_days),
      payment_deadline: form.payment_deadline,
    };

    setSubmitting(true);

    try {
      await purchasingGroupService.createGroup(payload);

      showToast("Purchasing group created successfully.");
      setShowCreateModal(false);
      setForm(emptyForm);
      await loadGroups();
    } catch (error) {
      showToast(
        error.response?.data?.message || "Unable to create purchasing group.",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  /* ---------- Cancel group ---------- */

  const openCancelModal = (group) => {
    setSelectedGroup(group);
    setCancelReason("");
    setShowCancelModal(true);
  };

  const handleCancelGroup = async (event) => {
    event.preventDefault();

    if (cancelReason.trim().length < 5) {
      showToast("Please provide a reason of at least 5 characters.", "error");
      return;
    }

    if (cancelReason.trim().length > 500) {
      showToast("The reason cannot exceed 500 characters.", "error");
      return;
    }

    setSubmitting(true);

    try {
      await purchasingGroupService.cancelGroup(
        getGroupId(selectedGroup),
        cancelReason.trim()
      );

      showToast("Purchasing group cancelled successfully.");
      setShowCancelModal(false);
      setSelectedGroup(null);
      setCancelReason("");
      await loadGroups();
    } catch (error) {
      showToast(
        error.response?.data?.message || "Unable to cancel this group.",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  /* ---------- Group details ---------- */

  const loadGroupPayments = async (groupId, status = "all") => {
    setPaymentsLoading(true);

    try {
      const params = { page: 1, limit: 100 };

      if (status !== "all") {
        params.status = status;
      }

      const response = await purchasingGroupService.getGroupContributions(
        groupId,
        params
      );

      setGroupContributions(response?.data?.contributions || []);
    } catch (error) {
      showToast(
        error.response?.data?.message || "Unable to load group payments.",
        "error"
      );
    } finally {
      setPaymentsLoading(false);
    }
  };

  const openGroupDetails = async (group) => {
    const groupId = getGroupId(group);

    setSelectedGroup(group);
    setShowDetailsModal(true);
    setDetailsTab("overview");
    setPaymentFilter("all");
    setGroupDetails(null);
    setGroupMembers([]);
    setMemberSummary(null);
    setGroupContributions([]);
    setPhotos({ members: {}, leader: null });
    openGroupRef.current = groupId;

    // Not awaited: without photos the tables simply show initials.
    memberService
      .getGroupDetails(groupId)
      .then((response) => {
        if (openGroupRef.current !== groupId) return;
        setPhotos({
          members: Object.fromEntries(
            (response?.data?.members || []).map((m) => [m.id, m.profile_picture_url])
          ),
          leader: response?.data?.group?.leader_profile_picture_url || null,
        });
      })
      .catch(() => {});

    setDetailsLoading(true);

    try {
      const response = await purchasingGroupService.getGroup(groupId);
      setGroupDetails(response?.data?.group || response?.data || null);
    } catch (error) {
      showToast(
        error.response?.data?.message || "Unable to load group details.",
        "error"
      );
    } finally {
      setDetailsLoading(false);
    }

    setMembersLoading(true);

    try {
      const response = await purchasingGroupService.getGroupMembers(groupId);
      const memberData = response?.data;

      setGroupMembers(memberData?.members || []);
      setMemberSummary(memberData?.summary || null);
    } catch (error) {
      showToast(
        error.response?.data?.message || "Unable to load group members.",
        "error"
      );
    } finally {
      setMembersLoading(false);
    }

    await loadGroupPayments(groupId, "all");
  };

  const handlePaymentFilter = async (status) => {
    setPaymentFilter(status);

    if (selectedGroup) {
      await loadGroupPayments(getGroupId(selectedGroup), status);
    }
  };

  /* ---------- Table columns ---------- */

  const columns = [
    {
      key: "group",
      label: "Group",
      render: (group) => (
        <div className="flex items-center gap-3 text-left">
          <ProductThumb group={group} />

          <div className="min-w-0">
            <p className="max-w-xs truncate font-bold">
              {group.name || "Unnamed group"}
            </p>
            <p className={`mt-0.5 max-w-xs truncate text-xs ${mutedCell}`}>
              {getProductName(group)}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "bulk_price",
      label: "Bulk price",
      render: (group) => (
        <span className="font-bold">{formatCurrency(group.bulk_price)}</span>
      ),
    },
    {
      key: "target_quantity",
      label: "Target quantity",
      render: (group) => `${group.target_quantity ?? 0} units`,
    },
    {
      key: "status",
      label: "Status",
      render: (group) => <StatusBadge status={getGroupStatus(group)} />,
    },
    {
      key: "created",
      label: "Created",
      render: (group) => (
        <span className={mutedCell}>
          {formatDate(group.created_at || group.createdAt)}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Action",
      headerClassName: "text-right",
      cellClassName: "text-right",
      render: (group) => {
        const canCancel = getGroupStatus(group) === "open";

        return (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              aria-label={`View ${group.name}`}
              title="View group"
              onClick={(event) => {
                event.stopPropagation();
                openGroupDetails(group);
              }}
              className="flex min-h-10 min-w-10 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-stone-100 group-hover/row:text-white group-hover/row:hover:bg-white/20"
            >
              <Eye size={19} />
            </button>

            {canCancel && (
              <Dropdown
                items={[
                  {
                    label: "Cancel group",
                    icon: <Ban size={16} />,
                    danger: true,
                    onClick: () => openCancelModal(group),
                  },
                ]}
              />
            )}
          </div>
        );
      },
    },
  ];

  const memberColumns = [
    {
      key: "member",
      label: "Member",
      render: (member) => (
        <PersonCell
          person={{ full_name: member.full_name, profile_picture_url: photos.members[member.id] }}
          details={[
            ["Phone", member.phone || "Not provided"],
            ["Units", member.quantity],
            ["Amount due", formatCurrency(member.amount_due)],
            ["Joined", formatDate(member.joined_at)],
            ["Status", String(member.status || "").replace(/_/g, " ")],
          ]}
        />
      ),
    },
    {
      key: "phone",
      label: "Phone",
      render: (member) => (
        <span className={mutedCell}>{member.phone || "Not provided"}</span>
      ),
    },
    {
      key: "quantity",
      label: "Units",
      render: (member) => member.quantity ?? 0,
    },
    {
      key: "amount_due",
      label: "Amount due",
      render: (member) => (
        <span className="font-bold">{formatCurrency(member.amount_due)}</span>
      ),
    },
    {
      key: "joined",
      label: "Joined",
      render: (member) => (
        <span className={mutedCell}>{formatDate(member.joined_at)}</span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (member) => (
        <div>
          <StatusBadge status={member.status} />
          {member.left_at && (
            <p className={`mt-1 text-xs ${mutedCell}`}>
              Left: {formatDate(member.left_at)}
            </p>
          )}
        </div>
      ),
    },
  ];

  const paymentColumns = [
    {
      key: "member",
      label: "Member",
      render: (payment) => {
        const member = payment.groupMember;
        const person = member || payment.submitter;

        return (
          <PersonCell
            person={{
              full_name: member?.full_name || payment.submitter?.full_name,
              // A member without an account never borrows the submitter's photo.
              profile_picture_url: member
                ? member.user?.profile_picture_url
                : payment.submitter?.profile_picture_url,
            }}
            details={[["Phone", person?.phone], ["Email", member ? null : person?.email]]}
          />
        );
      },
    },
    {
      key: "amount",
      label: "Amount",
      render: (payment) => (
        <span className="font-bold">{formatCurrency(payment.amount)}</span>
      ),
    },
    {
      key: "type",
      label: "Type",
      render: (payment) => (
        <span className="capitalize">{payment.type || "Payment"}</span>
      ),
    },
    {
      key: "method",
      label: "Method",
      render: (payment) => (
        <span className={`capitalize ${mutedCell}`}>
          {payment.method || "Not specified"}
        </span>
      ),
    },
    {
      key: "date",
      label: "Date",
      render: (payment) => (
        <span className={mutedCell}>
          {formatDate(payment.payment_date || payment.createdAt)}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (payment) => <StatusBadge status={payment.status} />,
    },
  ];

  const emptyMessage = (
    <div className="flex flex-col items-center gap-2">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary">
        <Package size={26} />
      </span>
      <p className="font-bold text-text">No purchasing groups found</p>
      <p className="max-w-sm text-sm text-text-muted">
        {groups.length === 0
          ? "You have not created any purchasing groups yet."
          : "Try changing your search or status filter."}
      </p>
      {groups.length === 0 && (
        <button
          type="button"
          onClick={openCreateModal}
          className="mt-1 text-sm font-bold text-primary-dark underline"
        >
          Create your first group
        </button>
      )}
    </div>
  );

  const detailsGroup = groupDetails || selectedGroup;

  return (
    <div className="space-y-6">
      {/* Page heading */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-text sm:text-3xl">
            Purchasing Groups
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            {counts.all} {counts.all === 1 ? "group" : "groups"} found
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
        >
          <Plus size={17} />
          Create Group
        </button>
      </div>

      {/* Statistics */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Groups"
          value={loading ? "..." : counts.all}
          description="All purchasing groups"
          icon={Layers}
        />
        <StatCard
          label="Open Groups"
          value={loading ? "..." : counts.open}
          description="Accepting members"
          icon={Users}
        />
        <StatCard
          label="Ordered Groups"
          value={loading ? "..." : counts.ordered}
          description="Supplier order placed"
          icon={Package}
        />
        <StatCard
          label="Completed Groups"
          value={loading ? "..." : counts.completed}
          description="Successfully completed"
          icon={CheckCircle2}
        />
      </div>

      {/* Requests from group leaders, waiting for Admin's price */}
      <GroupRequests onDecided={loadGroups} />

      {/* Table section */}
      <section className="space-y-5 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6">
        {/* Status tabs */}
        <div className="flex gap-6 overflow-x-auto border-b border-line">
          {statusTabs.map((tab) => {
            const selected = statusFilter === tab.value;

            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.value);
                  setCurrentPage(1);
                }}
                className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-semibold transition-colors ${
                  selected
                    ? "border-primary-dark text-primary-dark"
                    : "border-transparent text-text-muted hover:text-primary"
                }`}
              >
                {tab.label}
                <span className="ml-1.5 text-xs opacity-70">
                  {counts[tab.value]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search by group or product name..."
            className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-primary"
          />
        </div>

        <Table
          columns={columns}
          data={paginatedGroups}
          loading={loading}
          emptyMessage={emptyMessage}
          onRowClick={openGroupDetails}
        />

        {/* Pagination */}
        {!loading && filteredGroups.length > 0 && (
          <div className="flex flex-col gap-3 text-sm text-text-muted sm:flex-row sm:items-center sm:justify-between">
            <p>
              Showing {pageStart + 1}-
              {Math.min(pageStart + PAGE_SIZE, filteredGroups.length)} of{" "}
              {filteredGroups.length}
            </p>

            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={safePage === 1}
                  onClick={() => setCurrentPage(safePage - 1)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-blush hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  <ChevronLeft size={18} />
                </button>

                {Array.from({ length: totalPages }, (_, index) => index + 1).map(
                  (number) => (
                    <button
                      key={number}
                      type="button"
                      onClick={() => setCurrentPage(number)}
                      className={`h-9 min-w-9 rounded-lg px-2 text-sm font-semibold transition ${
                        number === safePage
                          ? "bg-primary-dark text-white"
                          : "hover:bg-blush hover:text-primary"
                      }`}
                    >
                      {number}
                    </button>
                  )
                )}

                <button
                  type="button"
                  aria-label="Next page"
                  disabled={safePage === totalPages}
                  onClick={() => setCurrentPage(safePage + 1)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-blush hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Create group modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeCreateModal();
          }}
        >
          <div className="my-auto w-full max-w-2xl animate-fade-up overflow-hidden rounded-3xl border border-line bg-cream shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-lg font-extrabold text-text">
                  Create Purchasing Group
                </h2>
                <p className="mt-1 text-sm text-text-muted">
                  Set up a new group purchase.
                </p>
              </div>

              <button
                type="button"
                onClick={closeCreateModal}
                disabled={submitting}
                className="rounded-lg p-2 text-text-muted transition hover:bg-blush hover:text-primary"
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateGroup}>
              <div className="max-h-[70vh] space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-text">
                    Group Name *
                  </label>
                  <input
                    name="name"
                    value={form.name}
                    onChange={updateForm}
                    placeholder="e.g. December iPhone Group Purchase"
                    className={inputClass}
                  />
                  {formErrors.name && (
                    <p className="mt-1 text-xs font-semibold text-primary-dark">
                      {formErrors.name}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-text">
                    Product *
                  </label>
                  <select
                    name="product_id"
                    value={form.product_id}
                    onChange={updateForm}
                    disabled={productsLoading}
                    className={`${inputClass} disabled:opacity-60`}
                  >
                    <option value="">
                      {productsLoading
                        ? "Loading products..."
                        : "Select a product"}
                    </option>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name}
                      </option>
                    ))}
                  </select>
                  {formErrors.product_id && (
                    <p className="mt-1 text-xs font-semibold text-primary-dark">
                      {formErrors.product_id}
                    </p>
                  )}
                  {!productsLoading && products.length === 0 && (
                    <p className="mt-1 text-xs text-amber-700">
                      No active products found. Add a product before creating a
                      group.
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-text">
                    Description
                  </label>
                  <textarea
                    name="description"
                    value={form.description}
                    onChange={updateForm}
                    rows={3}
                    placeholder="Give members more information about this group..."
                    className={`${inputClass} resize-none`}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-text">
                      Bulk Price (₦) *
                    </label>
                    <input
                      type="number"
                      name="bulk_price"
                      value={form.bulk_price}
                      onChange={updateForm}
                      min="0.01"
                      step="0.01"
                      placeholder="e.g. 350000"
                      className={inputClass}
                    />
                    {formErrors.bulk_price && (
                      <p className="mt-1 text-xs font-semibold text-primary-dark">
                        {formErrors.bulk_price}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-semibold text-text">
                      Target Quantity *
                    </label>
                    <input
                      type="number"
                      name="target_quantity"
                      value={form.target_quantity}
                      onChange={updateForm}
                      min="1"
                      step="1"
                      placeholder="e.g. 10"
                      className={inputClass}
                    />
                    {formErrors.target_quantity && (
                      <p className="mt-1 text-xs font-semibold text-primary-dark">
                        {formErrors.target_quantity}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-semibold text-text">
                      Max Units Per Member *
                    </label>
                    <input
                      type="number"
                      name="max_units_per_member"
                      value={form.max_units_per_member}
                      onChange={updateForm}
                      min="1"
                      step="1"
                      className={inputClass}
                    />
                    {formErrors.max_units_per_member && (
                      <p className="mt-1 text-xs font-semibold text-primary-dark">
                        {formErrors.max_units_per_member}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-semibold text-text">
                      Replacement Period (Days) *
                    </label>
                    <input
                      type="number"
                      name="replacement_period_days"
                      value={form.replacement_period_days}
                      onChange={updateForm}
                      min="1"
                      step="1"
                      className={inputClass}
                    />
                    {formErrors.replacement_period_days && (
                      <p className="mt-1 text-xs font-semibold text-primary-dark">
                        {formErrors.replacement_period_days}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-text">
                    Payment Deadline *
                  </label>
                  <input
                    type="date"
                    name="payment_deadline"
                    value={form.payment_deadline}
                    onChange={updateForm}
                    className={inputClass}
                  />
                  {formErrors.payment_deadline && (
                    <p className="mt-1 text-xs font-semibold text-primary-dark">
                      {formErrors.payment_deadline}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-line bg-white p-4">
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      name="withdrawals_allowed"
                      checked={form.withdrawals_allowed}
                      onChange={updateForm}
                      className="mt-1 h-4 w-4 accent-primary-dark"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-text">
                        Allow member withdrawals
                      </span>
                      <span className="mt-1 block text-xs text-text-muted">
                        Members can request to leave this group according to the
                        platform's withdrawal rules.
                      </span>
                    </span>
                  </label>
                </div>

                <p className="text-xs text-text-muted">
                  Contribution mode is currently set to flexible. Members can
                  make contributions without a fixed installment schedule.
                </p>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-line px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
                <button
                  type="button"
                  onClick={closeCreateModal}
                  disabled={submitting}
                  className="rounded-xl border border-line px-5 py-3 text-sm font-semibold text-text transition hover:bg-white disabled:opacity-60"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={
                    submitting || productsLoading || products.length === 0
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-6 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting && <Loader2 size={17} className="animate-spin" />}
                  {submitting ? "Creating Group..." : "Create Group"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Group details modal */}
      {showDetailsModal && selectedGroup && detailsGroup && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowDetailsModal(false);
            }
          }}
        >
          <div className="my-auto flex max-h-[95vh] w-full max-w-5xl animate-fade-up flex-col overflow-hidden rounded-3xl border border-line bg-cream shadow-2xl">
            {(() => {
              const group = detailsGroup;
              const leader = group.leader || {};
              const product = group.product || {};
              const canCancel = getGroupStatus(group) === "open";

              return (
                <>
                  <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
                    <div className="flex min-w-0 items-center gap-3">
                      <ProductThumb group={group} size="h-12 w-12" />
                      <div className="min-w-0">
                        <h2 className="truncate text-lg font-extrabold text-text">
                          {group.name}
                        </h2>
                        <p className="mt-0.5 truncate text-xs text-text-muted">
                          Group #{getGroupId(group)} · {getProductName(group)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowDetailsModal(false)}
                      className="shrink-0 rounded-lg p-2 text-text-muted transition hover:bg-blush hover:text-primary"
                      aria-label="Close details"
                    >
                      <X size={20} />
                    </button>
                  </div>

                  <div className="flex gap-6 overflow-x-auto border-b border-line px-5 sm:px-6">
                    {[
                      ["overview", "Overview"],
                      ["members", `Members (${groupMembers.length})`],
                      ["payments", "Payments"],
                    ].map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setDetailsTab(value)}
                        className={`-mb-px whitespace-nowrap border-b-2 py-3 text-sm font-semibold transition-colors ${
                          detailsTab === value
                            ? "border-primary-dark text-primary-dark"
                            : "border-transparent text-text-muted hover:text-primary"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex-1 overflow-y-auto p-5 sm:p-6">
                    {detailsTab === "overview" && (
                      <div className="space-y-5">
                        {detailsLoading ? (
                          <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-text-muted">
                            <Loader2 size={20} className="animate-spin" />
                            Loading group information...
                          </div>
                        ) : (
                          <>
                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                              <div className="rounded-2xl border border-line bg-white p-4">
                                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                                  Group status
                                </p>
                                <div className="mt-2">
                                  <StatusBadge status={getGroupStatus(group)} />
                                </div>
                              </div>

                              <div className="rounded-2xl border border-line bg-white p-4">
                                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                                  Regular price
                                </p>
                                <p className="mt-2 text-lg font-extrabold text-text">
                                  {formatCurrency(group.regular_price)}
                                </p>
                              </div>

                              <div className="rounded-2xl border border-line bg-white p-4">
                                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                                  Bulk price
                                </p>
                                <p className="mt-2 text-lg font-extrabold text-green-700">
                                  {formatCurrency(group.bulk_price)}
                                </p>
                              </div>

                              <div className="rounded-2xl border border-line bg-white p-4">
                                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                                  Target quantity
                                </p>
                                <p className="mt-2 text-lg font-extrabold text-text">
                                  {group.target_quantity ?? 0}
                                </p>
                              </div>

                              <div className="rounded-2xl border border-line bg-white p-4">
                                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                                  Reserved units
                                </p>
                                <p className="mt-2 text-lg font-extrabold text-text">
                                  {memberSummary?.reserved_quantity ?? 0}
                                </p>
                              </div>

                              <div className="rounded-2xl border border-line bg-white p-4">
                                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                                  Available units
                                </p>
                                <p className="mt-2 text-lg font-extrabold text-text">
                                  {memberSummary?.available_quantity ??
                                    group.target_quantity ??
                                    0}
                                </p>
                              </div>
                            </div>

                            <div className="grid gap-5 lg:grid-cols-2">
                              <div className="rounded-2xl border border-line bg-white p-5">
                                <h3 className="font-extrabold text-text">
                                  Product information
                                </h3>
                                <div className="mt-4 flex items-center gap-3">
                                  <ProductThumb group={group} size="h-14 w-14" />
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-bold text-text">
                                      {product.name || getProductName(group)}
                                    </p>
                                    <p className="mt-0.5 text-sm text-text-muted">
                                      Category:{" "}
                                      {product.category || "Not specified"}
                                    </p>
                                    <p className="text-sm text-text-muted">
                                      Unit: {product.unit || "Not specified"}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              <div className="rounded-2xl border border-line bg-white p-5">
                                <h3 className="font-extrabold text-text">
                                  Group leader
                                </h3>
                                <div className="mt-4">
                                  <PersonCell
                                    person={{
                                      full_name: leader.full_name || "Not available",
                                      profile_picture_url: photos.leader,
                                    }}
                                    subtitle={`Leader ID: ${leader.id ?? "Not available"}`}
                                    details={[["Group", group.name], ["Role in group", "Group leader"]]}
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="rounded-2xl border border-line bg-white p-5">
                              <h3 className="font-extrabold text-text">
                                Group settings
                              </h3>

                              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                <InfoItem label="Contribution mode">
                                  <span className="capitalize">
                                    {group.contribution_mode || "Flexible"}
                                  </span>
                                </InfoItem>
                                <InfoItem label="Max units per member">
                                  {group.max_units_per_member ?? "Not specified"}
                                </InfoItem>
                                <InfoItem label="Withdrawals allowed">
                                  {group.withdrawals_allowed ? "Yes" : "No"}
                                </InfoItem>
                                <InfoItem label="Replacement period">
                                  {group.replacement_period_days ?? 0} days
                                </InfoItem>
                                <InfoItem label="Payment deadline">
                                  {formatDate(group.payment_deadline)}
                                </InfoItem>
                                <InfoItem label="Expected delivery">
                                  {formatDate(group.expected_delivery_date)}
                                </InfoItem>
                                <InfoItem label="Created">
                                  {formatDate(
                                    group.created_at || group.createdAt
                                  )}
                                </InfoItem>
                              </div>

                              {group.description && (
                                <div className="mt-5 border-t border-line pt-4">
                                  <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                                    Description
                                  </p>
                                  <p className="mt-2 whitespace-pre-line text-sm leading-6 text-text">
                                    {group.description}
                                  </p>
                                </div>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {detailsTab === "members" && (
                      <div className="space-y-4">
                        <div className="grid gap-3 sm:grid-cols-3">
                          <SummaryCard
                            label="Total records"
                            value={
                              memberSummary?.total_members ??
                              groupMembers.length
                            }
                            description="Membership records"
                            icon={Users}
                          />
                          <SummaryCard
                            label="Active members"
                            value={memberSummary?.active_members ?? 0}
                            description="Currently occupying units"
                            icon={CheckCircle2}
                          />
                          <SummaryCard
                            label="Withdrawn members"
                            value={memberSummary?.withdrawn_members ?? 0}
                            description="Previous memberships"
                            icon={AlertCircle}
                          />
                        </div>

                        <Table
                          columns={memberColumns}
                          data={groupMembers}
                          loading={membersLoading}
                          emptyMessage="No membership records found for this group."
                        />
                      </div>
                    )}

                    {detailsTab === "payments" && (
                      <div className="space-y-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <h3 className="font-extrabold text-text">
                              Group payment history
                            </h3>
                            <p className="mt-1 text-xs text-text-muted">
                              Payment submissions and their verification status.
                            </p>
                          </div>

                          <select
                            value={paymentFilter}
                            onChange={(event) =>
                              handlePaymentFilter(event.target.value)
                            }
                            className="rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                          >
                            <option value="all">All payments</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="pending">Pending</option>
                            <option value="rejected">Rejected</option>
                          </select>
                        </div>

                        <Table
                          columns={paymentColumns}
                          data={groupContributions}
                          loading={paymentsLoading}
                          emptyMessage="No payment records found for this selection."
                        />

                        <p className="text-xs text-text-muted">
                          Only confirmed payments count as verified
                          contributions. Pending submissions have not yet been
                          verified.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col-reverse gap-3 border-t border-line px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
                    <button
                      type="button"
                      onClick={() => setShowDetailsModal(false)}
                      className="rounded-xl border border-line px-5 py-3 text-sm font-semibold text-text transition hover:bg-white"
                    >
                      Close
                    </button>

                    <Link
                      to={`/admin/groups/${getGroupId(group)}`}
                      className="rounded-xl border border-primary-dark px-5 py-3 text-center text-sm font-semibold text-primary-dark"
                    >
                      Review and manage
                    </Link>

                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowDetailsModal(false);
                          openCancelModal(group);
                        }}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-6 py-3 text-sm font-semibold text-white transition hover:opacity-90"
                      >
                        <Ban size={16} />
                        Cancel group
                      </button>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Cancel group modal */}
      {showCancelModal && selectedGroup && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-3 sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !submitting) {
              setShowCancelModal(false);
            }
          }}
        >
          <div className="w-full max-w-md animate-fade-up rounded-3xl border border-line bg-cream shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h2 className="font-extrabold text-text">
                  Cancel Purchasing Group
                </h2>
                <p className="mt-1 text-xs text-text-muted">
                  {selectedGroup.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                disabled={submitting}
                className="rounded-lg p-2 text-text-muted transition hover:bg-blush hover:text-primary"
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCancelGroup} className="space-y-4 p-5">
              <p className="text-sm leading-6 text-text-muted">
                Please provide a reason for cancelling this purchasing group.
                Only open groups without a supplier order can be cancelled.
              </p>

              <div>
                <label className="mb-2 block text-sm font-semibold text-text">
                  Cancellation Reason *
                </label>
                <textarea
                  value={cancelReason}
                  onChange={(event) => setCancelReason(event.target.value)}
                  rows={4}
                  minLength={5}
                  maxLength={500}
                  placeholder="Explain why this group is being cancelled..."
                  className={`${inputClass} resize-none`}
                />
                <p className="mt-1 text-right text-xs text-text-muted">
                  {cancelReason.length}/500
                </p>
              </div>

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setShowCancelModal(false)}
                  disabled={submitting}
                  className="rounded-xl border border-line px-5 py-3 text-sm font-semibold text-text transition hover:bg-white"
                >
                  Go Back
                </button>

                <button
                  type="submit"
                  disabled={submitting || cancelReason.trim().length < 5}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting && <Loader2 size={17} className="animate-spin" />}
                  {submitting ? "Cancelling..." : "Confirm Cancellation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
