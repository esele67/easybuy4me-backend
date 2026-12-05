import { useCallback, useEffect, useRef, useState } from "react";
import {
  Plus,
  Search,
  Pencil,
  Package,
  CheckCircle2,
  Image as ImageIcon,
  X,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Power,
  Upload,
  Trash2,
  Eye,
} from "lucide-react";

import productService from "../../services/productService";
import { useToast } from "../../context/ToastContext";
import Table from "../../components/ui/Table";
import Dropdown from "../../components/ui/Dropdown";

const MAX_IMAGE_SIZE_MB = 5;
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

const units = [
  "piece",
  "bag",
  "kg",
  "litre",
  "carton",
  "jerrycan",
  "pack",
  "set",
  "bundle",
  "crate",
];

const statusTabs = [
  { value: "all", label: "All products" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

const emptyForm = {
  name: "",
  description: "",
  sku: "",
  category: "",
  image_url: "",
  unit: "piece",
  regular_price: "",
};

const formatPrice = (price) =>
  `₦${Number(price || 0).toLocaleString("en-NG", {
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

// Supports common response shapes returned by the upload endpoint.
const extractImageUrl = (response) => {
  const payload = response?.data ?? response;

  if (typeof payload === "string") return payload;

  return (
    payload?.url ||
    payload?.secure_url ||
    payload?.image_url ||
    payload?.file?.url ||
    payload?.data?.url ||
    payload?.data?.secure_url ||
    payload?.data?.image_url ||
    response?.url ||
    response?.secure_url ||
    null
  );
};

const extractTotal = (response) =>
  response?.data?.pagination?.total ?? response?.pagination?.total ?? 0;

const mutedCell =
  "text-text-muted transition-colors group-hover/row:text-white/80";

const inputClass =
  "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary";

function StatusBadge({ status }) {
  const active = String(status).toLowerCase() === "active";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold capitalize ${
        active ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          active ? "bg-green-500" : "bg-red-500"
        }`}
      />
      {status}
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

function DetailItem({ label, children }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold text-text">{children}</p>
    </div>
  );
}

export default function Products() {
  const { showToast } = useToast();
  const fileInputRef = useRef(null);

  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  });

  // Catalogue-wide statistics (not affected by search, filters or paging)
  const [stats, setStats] = useState({ total: 0, active: 0 });
  const [statsLoading, setStatsLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [localPreview, setLocalPreview] = useState("");

  const [viewingProduct, setViewingProduct] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 400);

    return () => clearTimeout(timer);
  }, [search]);

  // Release the temporary preview URL when it changes or the page unmounts.
  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  const loadStats = useCallback(async () => {
    try {
      const [allResponse, activeResponse] = await Promise.all([
        productService.getProducts({ page: 1, limit: 1 }),
        productService.getProducts({ page: 1, limit: 1, status: "active" }),
      ]);

      setStats({
        total: extractTotal(allResponse),
        active: extractTotal(activeResponse),
      });
    } catch (error) {
      showToast(getErrorMessage(error), "error");
    } finally {
      setStatsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const loadProducts = useCallback(
    async (showLoader = true) => {
      if (showLoader) setLoading(true);

      try {
        const params = {
          page: pagination.page,
          limit: pagination.limit,
          search: debouncedSearch,
        };

        if (statusFilter !== "all") {
          params.status = statusFilter;
        }

        const response = await productService.getProducts(params);
        const result = response.data;

        setProducts(result?.products || []);
        setPagination((current) => ({
          ...current,
          ...(result?.pagination || {}),
        }));
      } catch (error) {
        showToast(getErrorMessage(error), "error");
      } finally {
        setLoading(false);
      }
    },
    [
      pagination.page,
      pagination.limit,
      debouncedSearch,
      statusFilter,
      showToast,
    ]
  );

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    setPagination((current) => ({ ...current, page: 1 }));
  }, [debouncedSearch, statusFilter]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setForm(emptyForm);
    setLocalPreview("");
    setModalOpen(true);
  };

  const openEditModal = (product) => {
    setViewingProduct(null);
    setEditingProduct(product);
    setForm({
      name: product.name || "",
      description: product.description || "",
      sku: product.sku || "",
      category: product.category || "",
      image_url: product.image_url || "",
      unit: product.unit || "piece",
      regular_price: product.regular_price ?? "",
    });
    setLocalPreview("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving || uploading) return;
    setModalOpen(false);
    setEditingProduct(null);
    setForm(emptyForm);
    setLocalPreview("");
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleFileSelect = async (event) => {
    const file = event.target.files?.[0];

    // Reset so the same file can be chosen again later.
    event.target.value = "";

    if (!file) return;

    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      showToast("Please choose a JPG, PNG or WEBP image.", "error");
      return;
    }

    if (file.size > MAX_IMAGE_SIZE_MB * 1024 * 1024) {
      showToast(`Image must be ${MAX_IMAGE_SIZE_MB}MB or smaller.`, "error");
      return;
    }

    setLocalPreview(URL.createObjectURL(file));
    setUploading(true);

    try {
      const response = await productService.uploadProductImage(file);
      const imageUrl = extractImageUrl(response);

      if (!imageUrl) {
        throw new Error("The image uploaded but no image URL was returned.");
      }

      setForm((current) => ({ ...current, image_url: imageUrl }));
      setLocalPreview("");
      showToast("Image uploaded successfully.", "success");
    } catch (error) {
      // Keep whatever image the product had before the failed upload.
      setLocalPreview("");
      showToast(getErrorMessage(error), "error");
    } finally {
      setUploading(false);
    }
  };

  const removeImage = () => {
    setForm((current) => ({ ...current, image_url: "" }));
    setLocalPreview("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (uploading) {
      showToast("Please wait for the image to finish uploading.", "error");
      return;
    }

    if (
      !form.name.trim() ||
      !form.regular_price ||
      Number(form.regular_price) <= 0
    ) {
      showToast("Please provide a product name and a valid price.", "error");
      return;
    }

    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      sku: form.sku.trim() || null,
      category: form.category.trim() || null,
      image_url: form.image_url || null,
      unit: form.unit,
      regular_price: Number(form.regular_price),
    };

    const wasEditing = Boolean(editingProduct);

    setSaving(true);

    try {
      if (wasEditing) {
        await productService.updateProduct(editingProduct.id, payload);
        showToast("Product updated successfully.", "success");
      } else {
        await productService.createProduct(payload);
        showToast("Product created successfully.", "success");
      }

      setModalOpen(false);
      setEditingProduct(null);
      setForm(emptyForm);
      setLocalPreview("");

      loadStats();

      // Editing stays on the current page. Creating jumps back to page 1.
      if (wasEditing || pagination.page === 1) {
        await loadProducts(false);
      } else {
        setPagination((current) => ({ ...current, page: 1 }));
      }
    } catch (error) {
      showToast(getErrorMessage(error), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (product) => {
    const nextStatus = product.status === "active" ? "inactive" : "active";

    setUpdatingId(product.id);

    try {
      await productService.updateProductStatus(product.id, nextStatus);

      showToast(
        nextStatus === "active"
          ? "Product activated successfully."
          : "Product deactivated successfully.",
        "success"
      );

      setViewingProduct((current) =>
        current?.id === product.id ? { ...current, status: nextStatus } : current
      );

      loadStats();
      await loadProducts(false);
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

  const filtersActive = Boolean(search) || statusFilter !== "all";
  const previewSrc = localPreview || form.image_url;

  const columns = [
    {
      key: "product",
      label: "Product",
      render: (product) => (
        <div className="flex items-center gap-3 text-left">
          {product.image_url ? (
            <img
              src={product.image_url}
              alt={product.name}
              className="h-11 w-11 shrink-0 rounded-xl border border-line object-cover"
            />
          ) : (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blush text-primary transition-colors group-hover/row:bg-white/20 group-hover/row:text-white">
              <ImageIcon size={19} />
            </span>
          )}

          <div className="min-w-0">
            <p className="max-w-xs truncate font-bold">{product.name}</p>
            <p className={`mt-0.5 max-w-xs truncate text-xs ${mutedCell}`}>
              {product.description || "No description"}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "sku",
      label: "SKU",
      render: (product) => (
        <span className={mutedCell}>{product.sku || "—"}</span>
      ),
    },
    {
      key: "category",
      label: "Category",
      render: (product) => (
        <span className={mutedCell}>{product.category || "Uncategorized"}</span>
      ),
    },
    {
      key: "unit",
      label: "Unit",
      render: (product) => (
        <span className={`capitalize ${mutedCell}`}>{product.unit || "—"}</span>
      ),
    },
    {
      key: "regular_price",
      label: "Regular price",
      render: (product) => (
        <span className="font-bold">{formatPrice(product.regular_price)}</span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (product) => <StatusBadge status={product.status} />,
    },
    {
      key: "actions",
      label: "Action",
      headerClassName: "text-right",
      cellClassName: "text-right",
      render: (product) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            aria-label={`View ${product.name}`}
            title="View product"
            onClick={(event) => {
              event.stopPropagation();
              setViewingProduct(product);
            }}
            className="flex min-h-10 min-w-10 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-stone-100 group-hover/row:text-white group-hover/row:hover:bg-white/20"
          >
            <Eye size={19} />
          </button>

          <Dropdown
            items={[
              {
                label: "Edit product",
                icon: <Pencil size={16} />,
                onClick: () => openEditModal(product),
              },
              {
                label:
                  product.status === "active"
                    ? "Deactivate product"
                    : "Activate product",
                icon: <Power size={16} />,
                danger: product.status === "active",
                disabled: updatingId === product.id,
                onClick: () => handleStatusChange(product),
              },
            ]}
          />
        </div>
      ),
    },
  ];

  const emptyMessage = (
    <div className="flex flex-col items-center gap-2">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary">
        <Package size={26} />
      </span>
      <p className="font-bold text-text">No products found</p>
      <p className="max-w-sm text-sm text-text-muted">
        {filtersActive
          ? "Try changing your search or filters."
          : "You haven't added any products yet."}
      </p>
      {!filtersActive && (
        <button
          type="button"
          onClick={openCreateModal}
          className="mt-1 text-sm font-bold text-primary-dark underline"
        >
          Add your first product
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Page heading */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-text sm:text-3xl">
            Products
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            {pagination.total} {pagination.total === 1 ? "product" : "products"}{" "}
            found
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
        >
          <Plus size={17} />
          Add Product
        </button>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          label="Total Products"
          value={statsLoading ? "..." : stats.total}
          description="Products in the catalogue"
          icon={Package}
        />
        <StatCard
          label="Active Products"
          value={statsLoading ? "..." : stats.active}
          description="Currently active"
          icon={CheckCircle2}
        />
      </div>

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
                onClick={() => setStatusFilter(tab.value)}
                className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-semibold transition-colors ${
                  selected
                    ? "border-primary-dark text-primary-dark"
                    : "border-transparent text-text-muted hover:text-primary"
                }`}
              >
                {tab.label}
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
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name, SKU or category..."
            className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-primary"
          />
        </div>

        <Table
          columns={columns}
          data={products}
          loading={loading}
          emptyMessage={emptyMessage}
          onRowClick={(product) => setViewingProduct(product)}
        />

        {/* Pagination */}
        {!loading && products.length > 0 && (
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

      {/* View product modal */}
      {viewingProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setViewingProduct(null);
          }}
        >
          <div className="my-auto w-full max-w-2xl animate-fade-up overflow-hidden rounded-3xl border border-line bg-cream shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <h2 className="break-words text-lg font-extrabold text-text">
                  {viewingProduct.name}
                </h2>
                <div className="mt-2">
                  <StatusBadge status={viewingProduct.status} />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setViewingProduct(null)}
                className="shrink-0 rounded-lg p-2 text-text-muted transition hover:bg-blush hover:text-primary"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="max-h-[65vh] space-y-5 overflow-y-auto p-5 sm:p-6">
              <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-2xl border border-line bg-white">
                {viewingProduct.image_url ? (
                  <img
                    key={viewingProduct.image_url}
                    src={viewingProduct.image_url}
                    alt={viewingProduct.name}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-text-muted">
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary">
                      <ImageIcon size={26} />
                    </span>
                    <p className="text-sm">No image uploaded</p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <DetailItem label="Regular price">
                  {formatPrice(viewingProduct.regular_price)}
                </DetailItem>
                <DetailItem label="Unit">
                  <span className="capitalize">
                    {viewingProduct.unit || "—"}
                  </span>
                </DetailItem>
                <DetailItem label="SKU">{viewingProduct.sku || "—"}</DetailItem>
                <DetailItem label="Category">
                  {viewingProduct.category || "Uncategorized"}
                </DetailItem>
                <DetailItem label="Added on">
                  {formatDate(viewingProduct.createdAt)}
                </DetailItem>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Description
                </p>
                <p className="mt-1 whitespace-pre-line text-sm text-text">
                  {viewingProduct.description || "No description provided."}
                </p>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-line px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                onClick={() => setViewingProduct(null)}
                className="rounded-xl border border-line px-5 py-3 text-sm font-semibold text-text transition hover:bg-white"
              >
                Close
              </button>

              <button
                type="button"
                onClick={() => openEditModal(viewingProduct)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-6 py-3 text-sm font-semibold text-white transition hover:opacity-90"
              >
                <Pencil size={16} />
                Edit product
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <div className="my-auto w-full max-w-2xl animate-fade-up rounded-3xl border border-line bg-cream shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-lg font-extrabold text-text">
                  {editingProduct ? "Edit product" : "Add new product"}
                </h2>
                <p className="mt-1 text-sm text-text-muted">
                  Enter the product information below.
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving || uploading}
                className="rounded-lg p-2 text-text-muted transition hover:bg-blush hover:text-primary disabled:opacity-50"
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="grid max-h-[65vh] grid-cols-1 gap-4 overflow-y-auto p-5 sm:grid-cols-2 sm:p-6">
                <div className="sm:col-span-2">
                  <label className="mb-2 block text-sm font-semibold text-text">
                    Product name *
                  </label>
                  <input
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    required
                    minLength={2}
                    maxLength={190}
                    placeholder="e.g. Samsung Galaxy A15"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-text">
                    SKU
                  </label>
                  <input
                    name="sku"
                    value={form.sku}
                    onChange={handleChange}
                    maxLength={40}
                    placeholder="Product code"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-text">
                    Category
                  </label>
                  <input
                    name="category"
                    value={form.category}
                    onChange={handleChange}
                    maxLength={100}
                    placeholder="e.g. Electronics"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-text">
                    Regular price (₦) *
                  </label>
                  <input
                    type="number"
                    name="regular_price"
                    value={form.regular_price}
                    onChange={handleChange}
                    min="0.01"
                    step="0.01"
                    required
                    placeholder="e.g. 150000"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-text">
                    Unit *
                  </label>
                  <select
                    name="unit"
                    value={form.unit}
                    onChange={handleChange}
                    required
                    className={inputClass}
                  >
                    {units.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit.charAt(0).toUpperCase() + unit.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Image upload */}
                <div className="sm:col-span-2">
                  <label className="mb-2 block text-sm font-semibold text-text">
                    Product image
                  </label>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPTED_IMAGE_TYPES.join(",")}
                    onChange={handleFileSelect}
                    className="hidden"
                  />

                  {previewSrc ? (
                    <div className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-4 sm:flex-row sm:items-center">
                      <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-xl border border-line bg-cream">
                        <img
                          key={previewSrc}
                          src={previewSrc}
                          alt="Product preview"
                          className="h-full w-full object-cover"
                          onError={(event) => {
                            event.currentTarget.style.display = "none";
                          }}
                        />

                        {uploading && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-white">
                            <Loader2 size={24} className="animate-spin" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-text">
                          {uploading ? "Uploading image..." : "Image ready"}
                        </p>
                        <p className="mt-0.5 text-xs text-text-muted">
                          {uploading
                            ? "Please wait, this only takes a moment."
                            : "This image will be saved with the product."}
                        </p>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={uploading}
                            className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs font-bold text-text transition hover:border-primary hover:text-primary disabled:opacity-50"
                          >
                            <Upload size={14} />
                            Replace image
                          </button>

                          <button
                            type="button"
                            onClick={removeImage}
                            disabled={uploading}
                            className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs font-bold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 size={14} />
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                      className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line bg-white px-4 py-8 text-center transition hover:border-primary hover:bg-blush/40 disabled:opacity-60"
                    >
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-blush text-primary">
                        <Upload size={22} />
                      </span>
                      <span className="text-sm font-bold text-text">
                        Click to upload an image
                      </span>
                      <span className="text-xs text-text-muted">
                        JPG, PNG or WEBP, up to {MAX_IMAGE_SIZE_MB}MB
                      </span>
                    </button>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-2 block text-sm font-semibold text-text">
                    Description
                  </label>
                  <textarea
                    name="description"
                    value={form.description}
                    onChange={handleChange}
                    rows={4}
                    placeholder="Describe the product..."
                    className={`${inputClass} resize-y`}
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-line px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving || uploading}
                  className="rounded-xl border border-line px-5 py-3 text-sm font-semibold text-text transition hover:bg-white disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-6 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {(saving || uploading) && (
                    <Loader2 size={17} className="animate-spin" />
                  )}
                  {uploading
                    ? "Uploading image..."
                    : saving
                      ? "Saving..."
                      : editingProduct
                        ? "Save changes"
                        : "Create product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}