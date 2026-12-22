import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Package, Search } from "lucide-react";

import groupLeaderService from "../../services/groupLeaderService";
import useLoad from "../../components/group-leader/useLoad";
import Skeleton from "../../components/ui/Skeleton";
import {
  Card,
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

export default function LeaderBrowseProducts() {
  const [params] = useSearchParams();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState(params.get("category") || "");
  const { data, error, loading, reload } = useLoad(() => groupLeaderService.getProducts());

  const products = data || [];
  const categories = [...new Set(products.map((p) => p.category).filter(Boolean))];
  const term = search.trim().toLowerCase();
  const shown = products.filter(
    (p) =>
      (!category || p.category === category) &&
      (!term || `${p.name} ${p.description || ""}`.toLowerCase().includes(term))
  );

  return (
    <div className="space-y-4">
      <PageHeading title="Browse products" subtitle="Choose what your group will buy." />
      <label className="flex h-12 items-center gap-2.5 rounded-2xl bg-white px-4">
        <Search size={18} className="text-text-muted" />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search products"
          aria-label="Search products"
          className="w-full bg-transparent text-[15px] text-text outline-none"
        />
      </label>

      {categories.length > 0 && (
        <ChipRow label="Categories">
          <Chip active={!category} onClick={() => setCategory("")}>All</Chip>
          {categories.map((name) => (
            <Chip key={name} active={category === name} onClick={() => setCategory(name)}>
              {name}
            </Chip>
          ))}
        </ChipRow>
      )}

      <ErrorBanner message={error} onRetry={reload} />

      {loading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : shown.length === 0 ? (
        <EmptyState icon={Package} title="No products found" message="Try another search or category." />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((product) => (
            <Card key={product.id} className="flex flex-col overflow-hidden">
              <ProductPhoto src={product.image_url} alt={product.name} fit="contain" className="aspect-[4/3] w-full rounded-none" />
              <div className="flex flex-1 flex-col gap-2 p-4">
                <p className="text-[15px] font-bold text-text">{product.name}</p>
                <p className="text-xs text-text-muted">
                  Regular {money(product.regular_price)} per {product.unit}
                </p>
                <p className="text-lg font-extrabold text-text">
                  {product.group_price ? `${money(product.group_price)} in a group` : "Group price not set"}
                </p>
                <div className="mt-auto grid grid-cols-2 gap-2 pt-2">
                  <Link to={`/group-leader/products/${product.id}`} className={`${secondaryButtonClass} !h-11 !px-2`}>
                    Details
                  </Link>
                  <Link to={`/group-leader/create?product=${product.id}`} className={`${primaryButtonClass} !h-11 !px-2`}>
                    Create group
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
