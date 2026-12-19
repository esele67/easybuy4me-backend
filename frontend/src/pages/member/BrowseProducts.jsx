import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  ShoppingBag,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Package,
  X,
  AlertCircle,
} from "lucide-react";

import memberService from "../../services/memberService";
import useMyGroupStanding from "../../hooks/useMyGroupStanding";
import ReplacementVacancies from "../../components/groups/ReplacementVacancies";

const PAGE_SIZE = 12;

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

const STYLES = `
  @keyframes bp-rise {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes bp-sheet {
    from { transform: translateY(100%); }
    to { transform: translateY(0); }
  }
  @keyframes bp-fade {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  .bp-rise {
    animation: bp-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
    animation-delay: var(--d, 0ms);
  }
  .bp-sheet { animation: bp-sheet 0.3s cubic-bezier(0.22, 1, 0.36, 1) both; }
  .bp-fade { animation: bp-fade 0.2s ease-out both; }
  .bp-noscroll { scrollbar-width: none; -ms-overflow-style: none; }
  .bp-noscroll::-webkit-scrollbar { display: none; }
  @media (prefers-reduced-motion: reduce) {
    .bp-rise, .bp-sheet, .bp-fade { animation: none; }
  }
`;

const selectClass =
  "min-w-0 flex-1 rounded-xl border border-line bg-white px-3 py-3 text-sm outline-none focus:border-primary";

const pageButton =
  "flex h-10 w-10 items-center justify-center rounded-lg transition hover:bg-blush hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent sm:h-9 sm:w-9";

// Whole amounts show without ".00" so prices stay short on small screens.
const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));

const getErrorMessage = (error) =>
  error?.response?.data?.message ||
  error?.message ||
  "Unable to load products. Please try again.";

// One short line describing what the member has paid for this product.
const paymentLine = (standing) => {
  switch (standing.state) {
    case "paid":
      return `Paid in full · ${formatCurrency(standing.confirmed)}`;
    case "submitted":
      return `Paid ${formatCurrency(standing.submitted)} · awaiting confirmation`;
    case "partial":
      return `Paid ${formatCurrency(standing.submitted)} of ${formatCurrency(
        standing.due
      )}`;
    default:
      return "Joined · not paid yet";
  }
};

function Chip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`h-9 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition active:scale-95 ${
        active
          ? "border-primary-dark bg-primary-dark text-white"
          : "border-line bg-white text-text"
      }`}
    >
      {children}
    </button>
  );
}

function ProductImage({ product }) {
  const [failedImage, setFailedImage] = useState("");
  const image = product.image_url;

  return image && image !== failedImage ? (
    <img
      src={image}
      alt={product.name}
      loading="lazy"
      onError={() => setFailedImage(image)}
      className="h-full w-full object-cover transition duration-300 sm:group-hover:scale-105"
    />
  ) : (
    <div className="flex h-full items-center justify-center bg-cream text-primary transition-colors duration-200 sm:bg-blush sm:group-hover:bg-white/20 sm:group-hover:text-white">
      <Package size={44} strokeWidth={1.4} />
    </div>
  );
}

function ProductCard({ product, index, standing, onView }) {
  const open = () => onView(product);

  return (
    <article
      role="link"
      tabIndex={0}
      aria-label={`View ${product.name}`}
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      }}
      className="bp-rise group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-line bg-cream shadow-sm transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98] sm:rounded-2xl sm:border-primary-dark/15 sm:shadow-md sm:hover:-translate-y-0.5 sm:hover:border-primary-dark sm:hover:bg-primary-dark sm:hover:shadow-lg sm:hover:shadow-primary-dark/25"
      style={{ "--d": `${Math.min(index, 8) * 50}ms` }}
    >
      {/* Cream on mobile so images without a background blend into the card. */}
      <div className="relative aspect-square overflow-hidden bg-cream sm:bg-blush">
        <ProductImage product={product} />

        {standing && (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-green-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
            <CheckCircle2 size={11} />
            Joined
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-2.5 sm:p-4">
        {product.category && (
          <p className="truncate text-[10px] font-bold uppercase tracking-wide text-primary transition-colors duration-200 sm:group-hover:text-white/75">
            {product.category}
          </p>
        )}

        <h3 className="mt-0.5 line-clamp-2 min-h-10 text-[13px] font-semibold leading-5 text-text transition-colors duration-200 sm:text-sm sm:font-bold sm:group-hover:text-white">
          {product.name}
        </h3>

        <p className="mt-1.5 flex flex-wrap items-baseline gap-x-1">
          <span className="text-base font-extrabold text-text transition-colors duration-200 sm:text-lg sm:group-hover:text-white">
            {formatCurrency(product.regular_price)}
          </span>
          <span className="text-[11px] text-text-muted transition-colors duration-200 sm:group-hover:text-white/75">
            / {product.unit}
          </span>
        </p>

        {standing && (
          <p
            className={`mt-1.5 text-[11px] font-semibold leading-snug transition-colors duration-200 sm:text-xs sm:font-bold sm:group-hover:text-white ${
              standing.state === "paid"
                ? "text-green-700"
                : standing.state === "unpaid"
                  ? "text-text-muted"
                  : "text-amber-700"
            }`}
          >
            {paymentLine(standing)}
          </p>
        )}

        <div className="mt-auto hidden pt-4 sm:block">
          <span className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary-dark px-3 py-3 text-sm font-semibold text-white transition group-hover:bg-white group-hover:text-primary-dark">
            <ShoppingBag size={16} />
            View product
          </span>
        </div>
      </div>
    </article>
  );
}

function ProductSkeleton() {
  return (
    <div className="animate-pulse overflow-hidden rounded-xl border border-line bg-cream sm:rounded-2xl">
      <div className="aspect-square bg-black/5" />
      <div className="space-y-2.5 p-2.5 sm:p-4">
        <div className="h-3 w-1/3 rounded bg-black/5" />
        <div className="h-4 w-4/5 rounded bg-black/5" />
        <div className="h-5 w-1/2 rounded bg-black/5" />
      </div>
    </div>
  );
}

// Mobile-only bottom sheet that holds the less-used "unit" filter.
function FilterSheet({ open, onClose, unit, onUnitChange, total, loading }) {
  useEffect(() => {
    if (!open) return undefined;

    const previousOverflow = document.body.style.overflow;
    const handleKey = (event) => event.key === "Escape" && onClose();

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKey);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="bp-fade fixed inset-0 z-[80] flex items-end bg-black/50 sm:hidden"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Filter products"
        className="bp-sheet max-h-[85dvh] w-full overflow-y-auto rounded-t-3xl bg-cream p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-text">Filter</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-text-muted"
          >
            <X size={18} />
          </button>
        </div>

        <p className="mt-4 text-sm font-semibold text-text">Sold per</p>

        <div className="mt-3 flex flex-wrap gap-2">
          <Chip active={!unit} onClick={() => onUnitChange("")}>
            All units
          </Chip>
          {units.map((item) => (
            <Chip
              key={item}
              active={unit === item}
              onClick={() => onUnitChange(item)}
            >
              {item}
            </Chip>
          ))}
        </div>

        <div className="mt-6 flex gap-2">
          {unit && (
            <button
              type="button"
              onClick={() => onUnitChange("")}
              className="h-12 rounded-xl border border-line bg-white px-5 text-sm font-semibold text-text"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="h-12 flex-1 rounded-xl bg-primary-dark text-sm font-bold text-white"
          >
            {loading
              ? "Show results"
              : `Show ${total || 0} ${total === 1 ? "product" : "products"}`}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function BrowseProducts() {
  const navigate = useNavigate();
  const requestId = useRef(0);

  const { byProductId } = useMyGroupStanding();

  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    totalPages: 1,
    total: 0,
  });
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [unit, setUnit] = useState("");
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);

  const fetchProducts = useCallback(
    async (page = 1) => {
      const currentRequest = ++requestId.current;

      setLoading(true);
      setError("");

      try {
        const response = await memberService.getProducts({
          page,
          limit: PAGE_SIZE,
          search: search.trim(),
          ...(category && { category }),
          ...(unit && { unit }),
        });

        // Ignore a slow response that has been replaced by a newer request.
        if (currentRequest !== requestId.current) return;

        const result = response?.data;
        const items = result?.products || [];

        setProducts(items);
        setPagination(
          result?.pagination || {
            page,
            totalPages: 1,
            total: items.length,
          }
        );

        setCategories((previous) => {
          const values = items
            .map((product) => product.category)
            .filter(Boolean);

          return [...new Set([...previous, ...values])].sort();
        });
      } catch (err) {
        if (currentRequest === requestId.current) {
          setError(getErrorMessage(err));
        }
      } finally {
        if (currentRequest === requestId.current) setLoading(false);
      }
    },
    [search, category, unit]
  );

  useEffect(() => {
    const timer = setTimeout(() => fetchProducts(1), 300);
    return () => clearTimeout(timer);
  }, [fetchProducts]);

  const clearFilters = () => {
    setSearch("");
    setCategory("");
    setUnit("");
  };

  const closeFilters = useCallback(() => setFilterOpen(false), []);

  const handleViewProduct = (item) => {
    navigate(`/member/products/${item.id}`);
  };

  const hasFilters = Boolean(search || category || unit);

  const firstItem =
    pagination.total === 0 ? 0 : (pagination.page - 1) * PAGE_SIZE + 1;
  const lastItem = Math.min(pagination.page * PAGE_SIZE, pagination.total);

  return (
    <div className="space-y-4 sm:space-y-6">
      <style>{STYLES}</style>

      <div>
        <p className="hidden text-sm font-semibold text-primary sm:block">
          Member marketplace
        </p>
        <h1 className="text-xl font-extrabold text-text sm:mt-1 sm:text-3xl">
          Browse Products
        </h1>
        <p className="mt-0.5 text-xs text-text-muted sm:mt-1 sm:text-sm">
          Find products and join purchasing groups to enjoy bulk prices.
        </p>
      </div>

      {/* Places left by withdrawing members. Hidden when there are none. */}
      <ReplacementVacancies
        onJoined={(data) => {
          const membershipId = data?.replacementMembership?.id;
          navigate(
            membershipId
              ? `/member/contributions?membership_id=${membershipId}`
              : "/member/contributions"
          );
        }}
      />

      <section className="scroll-mt-4 space-y-4 sm:space-y-5 sm:rounded-2xl sm:border sm:border-line sm:bg-cream sm:p-6 sm:shadow-sm">
        <div className="hidden gap-4 sm:flex">
          <span className="w-1.5 shrink-0 rounded-full bg-primary" />
          <div>
            <h2 className="text-xl font-extrabold text-text">
              Available products
            </h2>
            <p className="text-sm text-text-muted">
              {loading ? "Loading..." : `${pagination.total || 0} products found`}
            </p>
          </div>
        </div>

        {/* Toolbar: sticky on mobile so search and filters are always in reach */}
        <div className="sticky top-0 z-20 space-y-2.5 rounded-2xl bg-cream/95 p-2.5 shadow-sm backdrop-blur sm:static sm:space-y-5 sm:bg-transparent sm:p-0 sm:shadow-none sm:backdrop-blur-none">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search products"
                className="h-11 w-full rounded-xl border border-line bg-white pl-10 pr-3 text-base outline-none focus:border-primary sm:h-auto sm:py-3 sm:pr-4 sm:text-sm"
              />
            </div>

            <button
              type="button"
              onClick={() => setFilterOpen(true)}
              aria-label="Open filters"
              className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-white text-text transition active:scale-95 sm:hidden"
            >
              <SlidersHorizontal size={18} />
              {unit && (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-primary-dark" />
              )}
            </button>
          </div>

          {/* Mobile: swipeable category chips */}
          <div
            role="group"
            aria-label="Categories"
            className="bp-noscroll -mx-2.5 flex gap-2 overflow-x-auto px-2.5 sm:hidden"
          >
            <Chip active={!category} onClick={() => setCategory("")}>
              All
            </Chip>
            {categories.map((item) => (
              <Chip
                key={item}
                active={category === item}
                onClick={() => setCategory(category === item ? "" : item)}
              >
                {item}
              </Chip>
            ))}
          </div>

          {/* Tablet and desktop: the original dropdowns */}
          <div className="hidden flex-col gap-3 sm:flex sm:flex-row">
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className={selectClass}
            >
              <option value="">All categories</option>
              {categories.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>

            <select
              value={unit}
              onChange={(event) => setUnit(event.target.value)}
              className={selectClass}
            >
              <option value="">All units</option>
              {units.map((item) => (
                <option key={item} value={item}>
                  Per {item}
                </option>
              ))}
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 py-3 text-sm font-semibold text-text transition hover:bg-blush"
              >
                <X size={16} />
                Clear filters
              </button>
            )}
          </div>
        </div>

        {/* Mobile result count and applied filters */}
        <div className="flex items-center justify-between gap-3 px-0.5 text-xs font-semibold text-text-muted sm:hidden">
          <p>
            {loading
              ? "Loading..."
              : `${pagination.total || 0} ${
                  pagination.total === 1 ? "product" : "products"
                }`}
          </p>

          <div className="flex items-center gap-2">
            {unit && (
              <button
                type="button"
                onClick={() => setUnit("")}
                className="inline-flex items-center gap-1 rounded-full bg-blush px-2.5 py-1 text-primary-dark"
              >
                Per {unit}
                <X size={12} />
              </button>
            )}
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="font-bold text-primary-dark underline"
              >
                Clear all
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={19} className="mt-0.5 shrink-0" />
            <div>
              <p>{error}</p>
              <button
                type="button"
                onClick={() => fetchProducts(pagination.page)}
                className="mt-2 font-semibold underline"
              >
                Try again
              </button>
            </div>
          </div>
        )}

        {loading && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }, (_, index) => (
              <ProductSkeleton key={index} />
            ))}
          </div>
        )}

        {!loading && !error && products.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((product, index) => (
              <ProductCard
                key={product.id}
                product={product}
                index={index}
                standing={byProductId.get(String(product.id)) || null}
                onView={handleViewProduct}
              />
            ))}
          </div>
        )}

        {!loading && !error && products.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-white px-5 py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary">
              <Package size={26} />
            </span>
            <p className="font-bold text-text">No products found</p>
            <p className="max-w-sm text-sm text-text-muted">
              Try another search or change your filters.
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-1 text-sm font-bold text-primary-dark underline"
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        {!loading && !error && products.length > 0 && (
          <div className="flex flex-col items-center gap-3 text-sm text-text-muted sm:flex-row sm:justify-between">
            <p>
              Showing {firstItem}-{lastItem} of {pagination.total}
            </p>

            {pagination.totalPages > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={pagination.page <= 1}
                  onClick={() => fetchProducts(pagination.page - 1)}
                  className={pageButton}
                >
                  <ChevronLeft size={18} />
                </button>

                <span className="px-2 font-semibold">
                  Page {pagination.page} of {pagination.totalPages}
                </span>

                <button
                  type="button"
                  aria-label="Next page"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => fetchProducts(pagination.page + 1)}
                  className={pageButton}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <FilterSheet
        open={filterOpen}
        onClose={closeFilters}
        unit={unit}
        onUnitChange={setUnit}
        total={pagination.total}
        loading={loading}
      />
    </div>
  );
}