import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Loader2,
  Package,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";

import memberService from "../../services/memberService";
import useMyGroupStanding from "../../hooks/useMyGroupStanding";
import Modal from "../../components/ui/Modal";
import {
  EmptyState,
  ErrorBanner,
  PageHeading,
  ProductPhoto,
} from "../../components/member/ui";
import {
  Chip,
  ChipRow,
  primaryButtonClass,
  secondaryButtonClass,
} from "../../components/member/controls";
import { money } from "../../utils/memberFormat";

const PAGE_SIZE = 12;

const UNITS = [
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

const getErrorMessage = (error) =>
  error?.response?.data?.message ||
  error?.message ||
  "Unable to load products. Please try again.";

// One short line describing what the member has paid for this product.
const paymentLine = (standing) => {
  switch (standing.state) {
    case "paid":
      return `Paid in full · ${money(standing.confirmed)}`;
    case "submitted":
      return `Paid ${money(standing.submitted)} · awaiting confirmation`;
    case "partial":
      return `Paid ${money(standing.submitted)} of ${money(standing.due)}`;
    default:
      return "Joined · not paid yet";
  }
};

function ProductCard({ product, standing }) {
  return (
    <Link
      to={`/member/products/${product.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm transition active:scale-[0.98] lg:hover:-translate-y-0.5 lg:hover:shadow-md"
    >
      <div className="relative aspect-square overflow-hidden bg-cream">
        <ProductPhoto
          src={product.image_url}
          alt={product.name}
          className="h-full w-full"
        />

        {standing && (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-green-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
            <CheckCircle2 size={11} />
            Joined
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-3">
        {product.category && (
          <p className="truncate text-[10px] font-bold uppercase tracking-wide text-primary">
            {product.category}
          </p>
        )}

        <h3 className="mt-0.5 line-clamp-2 min-h-10 text-[13px] font-semibold leading-5 text-text">
          {product.name}
        </h3>

        <p className="mt-1.5 flex flex-wrap items-baseline gap-x-1">
          <span className="text-base font-extrabold text-text">
            {money(product.regular_price)}
          </span>
          <span className="text-[11px] text-text-muted">/ {product.unit}</span>
        </p>

        {standing && (
          <p
            className={`mt-1.5 text-[11px] font-semibold leading-snug ${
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
      </div>
    </Link>
  );
}

function ProductSkeleton() {
  return (
    <div className="animate-pulse overflow-hidden rounded-2xl border border-line bg-white">
      <div className="aspect-square bg-black/5" />
      <div className="space-y-2.5 p-3">
        <div className="h-3 w-1/3 rounded bg-black/5" />
        <div className="h-4 w-4/5 rounded bg-black/5" />
        <div className="h-5 w-1/2 rounded bg-black/5" />
      </div>
    </div>
  );
}

export default function BrowseProducts() {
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
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);

  const fetchProducts = useCallback(
    async (page = 1, { append = false } = {}) => {
      const currentRequest = ++requestId.current;

      if (append) setLoadingMore(true);
      else setLoading(true);
      setError("");

      try {
        const response = await memberService.getProducts({
          page,
          limit: PAGE_SIZE,
          search: search.trim(),
          ...(category && { category }),
          ...(unit && { unit }),
        });

        // Ignore a slow response that a newer request has replaced.
        if (currentRequest !== requestId.current) return;

        const result = response?.data;
        const items = result?.products || [];

        setProducts((previous) =>
          append
            ? [
                ...previous,
                ...items.filter(
                  (item) => !previous.some((known) => known.id === item.id)
                ),
              ]
            : items
        );

        setPagination(
          result?.pagination || { page, totalPages: 1, total: items.length }
        );

        setCategories((previous) => {
          const values = items.map((item) => item.category).filter(Boolean);
          return [...new Set([...previous, ...values])].sort();
        });
      } catch (err) {
        if (currentRequest === requestId.current) {
          setError(getErrorMessage(err));
          if (!append) setProducts([]);
        }
      } finally {
        if (currentRequest === requestId.current) {
          setLoading(false);
          setLoadingMore(false);
        }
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

  const hasFilters = Boolean(search || category || unit);
  const hasMore = pagination.page < pagination.totalPages;

  return (
    <div>
      <PageHeading
        title="Shop"
        subtitle="Find a product and join a purchasing group to pay less."
      />

      {/* Stays in reach while scrolling: search, filters and categories */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-10 -mx-4 space-y-3 bg-page/95 px-4 pb-3 pt-2 backdrop-blur sm:-mx-6 sm:px-6 lg:top-20 lg:mx-0 lg:px-0">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              size={18}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-text-muted"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search products"
              aria-label="Search products"
              className="h-12 w-full rounded-2xl border border-line bg-white pl-11 pr-11 text-base outline-none transition focus:border-primary-dark focus:ring-4 focus:ring-primary/10"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-text-muted"
              >
                <X size={17} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFilterOpen(true)}
            aria-label="Open filters"
            className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-line bg-white text-text transition active:scale-95"
          >
            <SlidersHorizontal size={19} />
            {unit && (
              <span className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-primary-dark" />
            )}
          </button>
        </div>

        <ChipRow label="Categories">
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
        </ChipRow>
      </div>

      <div className="mt-2 space-y-4">
        <div className="flex items-center justify-between gap-3 px-0.5 text-xs font-semibold text-text-muted">
          <p>
            {loading
              ? "Loading..."
              : `${pagination.total || 0} ${
                  pagination.total === 1 ? "product" : "products"
                }`}
          </p>

          <div className="flex items-center gap-3">
            {unit && (
              <button
                type="button"
                onClick={() => setUnit("")}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-blush px-3 text-primary-dark"
              >
                Per {unit}
                <X size={12} />
              </button>
            )}
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="h-8 font-bold text-primary-dark underline"
              >
                Clear all
              </button>
            )}
          </div>
        </div>

        <ErrorBanner
          message={error}
          onRetry={() => fetchProducts(1)}
        />

        {loading && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 8 }, (_, index) => (
              <ProductSkeleton key={index} />
            ))}
          </div>
        )}

        {!loading && products.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {products.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  standing={byProductId.get(String(product.id)) || null}
                />
              ))}
            </div>

            <div className="flex flex-col items-center gap-3 pt-2">
              <p className="text-xs text-text-muted">
                Showing {products.length} of {pagination.total}
              </p>
              {hasMore && (
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() =>
                    fetchProducts(pagination.page + 1, { append: true })
                  }
                  className={`${secondaryButtonClass} w-full sm:w-auto`}
                >
                  {loadingMore && <Loader2 size={17} className="animate-spin" />}
                  {loadingMore ? "Loading..." : "Load more"}
                </button>
              )}
            </div>
          </>
        )}

        {!loading && !error && products.length === 0 && (
          <EmptyState
            icon={Package}
            title="No products found"
            message="Try another search or change your filters."
            action={
              hasFilters
                ? { label: "Clear filters", onClick: clearFilters }
                : undefined
            }
          />
        )}
      </div>

      <Modal
        isOpen={filterOpen}
        onClose={closeFilters}
        title="Filter products"
        description="Choose how the product is sold."
        size="sm"
      >
        <p className="text-sm font-semibold text-text">Sold per</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Chip active={!unit} onClick={() => setUnit("")}>
            All units
          </Chip>
          {UNITS.map((item) => (
            <Chip
              key={item}
              active={unit === item}
              onClick={() => setUnit(item)}
            >
              {item}
            </Chip>
          ))}
        </div>

        <div className="mt-6 flex gap-2">
          {unit && (
            <button
              type="button"
              onClick={() => setUnit("")}
              className={secondaryButtonClass}
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={closeFilters}
            className={`${primaryButtonClass} flex-1`}
          >
            {loading
              ? "Show results"
              : `Show ${pagination.total || 0} ${
                  pagination.total === 1 ? "product" : "products"
                }`}
          </button>
        </div>
      </Modal>
    </div>
  );
}