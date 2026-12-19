import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Package,
  X,
  AlertCircle,
} from "lucide-react";

import memberService from "../../services/memberService";
import useMyGroupStanding from "../../hooks/useMyGroupStanding";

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
  .bp-rise {
    animation: bp-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
    animation-delay: var(--d, 0ms);
  }
  @media (prefers-reduced-motion: reduce) {
    .bp-rise { animation: none; }
  }
`;

const selectClass =
  "min-w-0 flex-1 rounded-xl border border-line bg-white px-3 py-3 text-sm outline-none focus:border-primary";

const pageButton =
  "flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-blush hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent";

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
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

function ProductImage({ product }) {
  const [failedImage, setFailedImage] = useState("");
  const image = product.image_url;

  return image && image !== failedImage ? (
    <img
      src={image}
      alt={product.name}
      loading="lazy"
      onError={() => setFailedImage(image)}
      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
    />
  ) : (
    <div className="flex h-full items-center justify-center bg-blush text-primary transition-colors duration-200 group-hover:bg-white/20 group-hover:text-white">
      <Package size={48} strokeWidth={1.4} />
    </div>
  );
}

function ProductCard({ product, index, standing, onView }) {
  return (
    <div
      className="bp-rise group flex flex-col overflow-hidden rounded-2xl border border-primary-dark/15 bg-cream shadow-md transition duration-200 hover:-translate-y-0.5 hover:border-primary-dark hover:bg-primary-dark hover:shadow-lg hover:shadow-primary-dark/25"
      style={{ "--d": `${Math.min(index, 8) * 50}ms` }}
    >
      <div className="relative aspect-square overflow-hidden bg-blush">
        <ProductImage product={product} />

        {product.category && (
          <span className="absolute left-3 top-3 max-w-[calc(100%-5.5rem)] truncate rounded-full bg-white/90 px-3 py-1 text-[10px] font-bold text-primary-dark shadow-sm">
            {product.category}
          </span>
        )}

        {standing && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-green-600 px-2.5 py-1 text-[10px] font-bold text-white shadow-sm">
            <CheckCircle2 size={12} />
            Joined
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <h3 className="line-clamp-2 min-h-10 text-sm font-bold text-text transition-colors duration-200 group-hover:text-white">
          {product.name}
        </h3>

        <p className="mt-1 text-xs text-text-muted transition-colors duration-200 group-hover:text-white/75">
          Per {product.unit}
        </p>

        <p className="mt-3 text-lg font-extrabold text-text transition-colors duration-200 group-hover:text-white">
          {formatCurrency(product.regular_price)}
        </p>

        {standing && (
          <p
            className={`mt-1.5 text-xs font-bold transition-colors duration-200 group-hover:text-white ${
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

        <div className="mt-auto pt-4">
          <button
            type="button"
            onClick={() => onView(product)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary-dark px-3 py-3 text-xs font-semibold text-white transition group-hover:bg-white group-hover:text-primary-dark sm:text-sm"
          >
            <ShoppingBag size={16} />
            View product
          </button>
        </div>
      </div>
    </div>
  );
}

function ProductSkeleton() {
  return (
    <div className="animate-pulse overflow-hidden rounded-2xl border border-line bg-cream">
      <div className="aspect-square bg-white/70" />
      <div className="space-y-3 p-4">
        <div className="h-4 w-3/4 rounded bg-white/70" />
        <div className="h-4 w-1/2 rounded bg-white/70" />
        <div className="h-10 rounded-xl bg-white/70" />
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

  const handleViewProduct = (item) => {
    navigate(`/member/products/${item.id}`);
  };

  const hasFilters = Boolean(search || category || unit);

  const firstItem =
    pagination.total === 0 ? 0 : (pagination.page - 1) * PAGE_SIZE + 1;
  const lastItem = Math.min(pagination.page * PAGE_SIZE, pagination.total);

  return (
    <div className="space-y-6">
      <style>{STYLES}</style>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-primary">
            Member marketplace
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-text sm:text-3xl">
            Browse Products
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            Find products and join purchasing groups to enjoy bulk prices.
          </p>
        </div>
      </div>

      <section className="scroll-mt-4 space-y-5 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6">
        <div className="flex gap-4">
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

        <div className="relative">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search products by name or category..."
            className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-primary"
          />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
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
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }, (_, index) => (
              <ProductSkeleton key={index} />
            ))}
          </div>
        )}

        {!loading && !error && products.length > 0 && (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-4">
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
          <div className="flex flex-col gap-3 text-sm text-text-muted sm:flex-row sm:items-center sm:justify-between">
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
    </div>
  );
}