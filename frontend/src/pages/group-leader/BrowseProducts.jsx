import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Package, Search, X } from "lucide-react";

import groupLeaderService from "../../services/groupLeaderService";
import useLoad from "../../components/group-leader/useLoad";
import Skeleton from "../../components/ui/Skeleton";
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

const PAGE_STEP = 12;

function ProductCard({ product }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
      <Link
        to={`/group-leader/products/${product.id}`}
        className="block transition active:opacity-80"
      >
        <div className="aspect-square overflow-hidden bg-cream">
          <ProductPhoto
            src={product.image_url}
            alt={product.name}
            className="h-full w-full !rounded-none"
          />
        </div>

        <div className="p-3 pb-2">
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

          <p
            className={`mt-1 text-[11px] font-semibold leading-snug ${
              product.group_price ? "text-green-700" : "text-text-muted"
            }`}
          >
            {product.group_price
              ? `${money(product.group_price)} in a group`
              : "Group price not set"}
          </p>
        </div>
      </Link>

      <div className="mt-auto flex flex-col gap-2 p-3 pt-1 sm:flex-row">
        <Link
          to={`/group-leader/products/${product.id}`}
          className={`${secondaryButtonClass} !h-10 !px-2 !text-[13px] sm:flex-1`}
        >
          Details
        </Link>
        <Link
          to={`/group-leader/create?product=${product.id}`}
          className={`${primaryButtonClass} !h-10 !px-2 !text-[13px] sm:flex-1`}
        >
          Create group
        </Link>
      </div>
    </article>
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
        <div className="h-10 w-full rounded bg-black/5" />
      </div>
    </div>
  );
}

export default function LeaderBrowseProducts() {
  const [params] = useSearchParams();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState(params.get("category") || "");
  const [visible, setVisible] = useState(PAGE_STEP);
  const { data, error, loading, reload } = useLoad(() =>
    groupLeaderService.getProducts()
  );

  const products = data || [];
  const categories = [
    ...new Set(products.map((p) => p.category).filter(Boolean)),
  ].sort();

  const term = search.trim().toLowerCase();
  const shown = products.filter(
    (p) =>
      (!category || p.category === category) &&
      (!term ||
        `${p.name} ${p.description || ""}`.toLowerCase().includes(term))
  );

  const hasFilters = Boolean(search || category);

  const changeSearch = (value) => {
    setSearch(value);
    setVisible(PAGE_STEP);
  };

  const changeCategory = (value) => {
    setCategory(value);
    setVisible(PAGE_STEP);
  };

  const clearFilters = () => {
    setSearch("");
    setCategory("");
    setVisible(PAGE_STEP);
  };

  return (
    <div>
      <PageHeading
        title="Browse products"
        subtitle="Choose what your group will buy."
      />

      {/* Stays in reach while scrolling: search and categories */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-10 -mx-4 space-y-3 bg-page/95 px-4 pb-3 pt-2 backdrop-blur sm:-mx-6 sm:px-6 lg:top-20 lg:mx-0 lg:px-0">
        <div className="relative">
          <Search
            size={18}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-text-muted"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => changeSearch(event.target.value)}
            placeholder="Search products"
            aria-label="Search products"
            className="h-12 w-full rounded-2xl border border-line bg-white pl-11 pr-11 text-base outline-none transition focus:border-primary-dark focus:ring-4 focus:ring-primary/10"
          />
          {search && (
            <button
              type="button"
              onClick={() => changeSearch("")}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-text-muted"
            >
              <X size={17} />
            </button>
          )}
        </div>

        {categories.length > 0 && (
          <ChipRow label="Categories">
            <Chip active={!category} onClick={() => changeCategory("")}>
              All
            </Chip>
            {categories.map((name) => (
              <Chip
                key={name}
                active={category === name}
                onClick={() => changeCategory(category === name ? "" : name)}
              >
                {name}
              </Chip>
            ))}
          </ChipRow>
        )}
      </div>

      <div className="mt-2 space-y-4">
        <div className="flex items-center justify-between gap-3 px-0.5 text-xs font-semibold text-text-muted">
          <p>
            {loading
              ? "Loading..."
              : `${shown.length} ${shown.length === 1 ? "product" : "products"}`}
          </p>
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

        <ErrorBanner message={error} onRetry={reload} />

        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 8 }, (_, index) => (
              <ProductSkeleton key={index} />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No products found"
            message="Try another search or category."
          />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {shown.slice(0, visible).map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>

            <div className="flex flex-col items-center gap-3 pt-2">
              <p className="text-xs text-text-muted">
                Showing {Math.min(visible, shown.length)} of {shown.length}
              </p>
              {visible < shown.length && (
                <button
                  type="button"
                  onClick={() => setVisible((count) => count + PAGE_STEP)}
                  className={`${secondaryButtonClass} w-full sm:w-auto`}
                >
                  Load more
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}