import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Loader2,
  Tag,
  Target,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";

import memberService from "../../services/memberService";
import { useToast } from "../../context/ToastContext";
import { useCelebration } from "../../context/CelebrationContext";
import Skeleton from "../../components/ui/Skeleton";
import {
  PaymentBadge,
  PaymentProgress,
} from "../../components/groups/PaymentStatus";
import useMyGroupStanding from "../../hooks/useMyGroupStanding";
import ReplacementVacancies from "../../components/groups/ReplacementVacancies";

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

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.message || error?.message || fallback;

const STYLES = `
  @keyframes pd-rise {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .pd-rise {
    animation: pd-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
    animation-delay: var(--d, 0ms);
  }
  @media (prefers-reduced-motion: reduce) {
    .pd-rise { animation: none; }
  }
`;

const stepperButton =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-white text-text transition hover:bg-blush disabled:cursor-not-allowed disabled:opacity-40";

// On mobile the image has no frame of its own, so product photos without a
// background blend straight into the cream panel. The white frame returns at md.
function ProductImage({ product }) {
  const [failedImage, setFailedImage] = useState("");
  const image = product.image_url;

  return image && image !== failedImage ? (
    <img
      src={image}
      alt={product.name}
      onError={() => setFailedImage(image)}
      className="h-full w-full rounded-xl object-contain p-1 sm:p-3 md:p-5"
    />
  ) : (
    <div className="flex h-full w-full items-center justify-center bg-transparent text-primary md:bg-blush">
      <Package size={72} strokeWidth={1.3} />
    </div>
  );
}

function InfoTile({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-white p-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blush text-primary">
        <Icon size={18} />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-text-muted">{label}</p>
        <p className="break-words text-sm font-bold text-text">
          {value || "Not specified"}
        </p>
      </div>
    </div>
  );
}

function SectionHeading({ title, description }) {
  return (
    <div className="flex gap-4">
      <span className="w-1.5 shrink-0 rounded-full bg-primary" />
      <div>
        <h2 className="text-xl font-extrabold text-text">{title}</h2>
        <p className="text-sm text-text-muted">{description}</p>
      </div>
    </div>
  );
}

function DetailsSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-6 w-40" />

      <div className="grid gap-5 rounded-2xl border border-line bg-cream p-4 sm:p-6 md:grid-cols-2">
        <Skeleton className="aspect-square w-full" />
        <div className="space-y-4">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-12 w-1/2" />
        </div>
      </div>

      <Skeleton className="h-72 w-full" />
    </div>
  );
}

// Shown instead of the quantity + "Join group" controls once the member
// has joined: how many units, what is due, what has been paid.
function JoinedPanel({ standing, product }) {
  const { membership, state } = standing;
  const settled = state === "paid" || state === "submitted";

  let actionLabel = "Make a contribution";
  if (settled) actionLabel = "View contributions";
  else if (state === "partial") actionLabel = "Pay balance";

  return (
    <div className="mt-5 border-t border-line pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-extrabold text-green-700">
          <CheckCircle2 size={18} />
          You've joined this group
        </p>
        <PaymentBadge state={state} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
        <InfoTile
          icon={Package}
          label="Units reserved"
          value={`${membership.quantity || 0} ${product.unit || "unit(s)"}`}
        />
        <InfoTile
          icon={Wallet}
          label="Total amount due"
          value={formatCurrency(standing.due)}
        />
        <InfoTile
          icon={CheckCircle2}
          label="Amount paid"
          value={formatCurrency(standing.submitted)}
        />
        <InfoTile
          icon={Clock}
          label="Balance"
          value={
            standing.balance > 0 ? formatCurrency(standing.balance) : "Settled"
          }
        />
      </div>

      <div className="mt-4">
        <PaymentProgress standing={standing} />
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        {settled ? (
          <span
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold ${
              state === "paid"
                ? "bg-green-100 text-green-700"
                : "bg-amber-100 text-amber-700"
            }`}
          >
            {state === "paid" ? <CheckCircle2 size={16} /> : <Clock size={16} />}
            {state === "paid"
              ? `Paid · ${formatCurrency(standing.confirmed)}`
              : `Payment submitted · ${formatCurrency(standing.submitted)}`}
          </span>
        ) : (
          <span />
        )}

        <Link
          to={`/member/contributions?membership_id=${membership.id}`}
          className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition sm:w-auto ${
            settled
              ? "border border-primary-dark text-primary-dark hover:bg-blush"
              : "bg-primary-dark text-white hover:opacity-90"
          }`}
        >
          <Wallet size={16} />
          {actionLabel}
        </Link>
      </div>
    </div>
  );
}

function GroupCard({
  group,
  product,
  index,
  standing,
  quantity,
  joining,
  anyJoining,
  onQuantityChange,
  onJoin,
  onReplacementJoined,
}) {
  const maximum = Number(group.max_units_per_member);
  const limit = maximum > 0 ? maximum : Infinity;

  const regularPrice = Number(group.regular_price || product.regular_price || 0);
  const bulkPrice = Number(group.bulk_price || 0);
  const savingPercent =
    regularPrice > 0 && bulkPrice > 0 && bulkPrice < regularPrice
      ? Math.round(((regularPrice - bulkPrice) / regularPrice) * 100)
      : 0;

  const units = Number(quantity);
  const validUnits = Number.isInteger(units) && units >= 1 && units <= limit;
  const total = validUnits ? bulkPrice * units : 0;

  const setUnits = (value) => {
    const next = Math.max(1, Math.min(limit, Number(value) || 1));
    onQuantityChange(group.id, String(next));
  };

  return (
    <article
      className={`pd-rise flex flex-col rounded-2xl border bg-cream p-4 shadow-sm sm:p-5 ${
        standing ? "border-green-300" : "border-line"
      }`}
      style={{ "--d": `${Math.min(index, 6) * 70}ms` }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words text-lg font-extrabold text-text">
            {group.name}
          </h3>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-text-muted">
            <UserRound size={13} />
            Led by {group.leader?.full_name || "Group leader"}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {standing && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-600 px-3 py-1 text-xs font-bold text-white">
              <CheckCircle2 size={13} />
              Joined
            </span>
          )}

          <span className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-xs font-bold capitalize text-green-700">
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {group.status || "open"}
          </span>
        </div>
      </div>

      {group.description && (
        <p className="mt-3 text-sm leading-6 text-text-muted">
          {group.description}
        </p>
      )}

      <div className="mt-4 flex items-end justify-between gap-3 rounded-2xl bg-primary-dark p-4 text-white">
        <div>
          <p className="text-xs font-semibold text-white/75">Group price</p>
          <p className="mt-1 text-2xl font-extrabold leading-none">
            {formatCurrency(bulkPrice)}
          </p>
          {regularPrice > 0 && (
            <p className="mt-2 text-xs text-white/70 line-through">
              {formatCurrency(regularPrice)}
            </p>
          )}
        </div>

        {savingPercent > 0 && (
          <span className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-extrabold text-primary-dark">
            Save {savingPercent}%
          </span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
        <InfoTile
          icon={Target}
          label="Target quantity"
          value={`${group.target_quantity ?? 0} units`}
        />
        <InfoTile
          icon={Users}
          label="Max per member"
          value={maximum > 0 ? `${maximum} units` : "No limit"}
        />
        <InfoTile
          icon={CalendarDays}
          label="Expected delivery"
          value={formatDate(group.expected_delivery_date)}
        />
        <InfoTile
          icon={Clock}
          label="Payment deadline"
          value={formatDate(group.payment_deadline)}
        />
      </div>

      {standing ? (
        <JoinedPanel standing={standing} product={product} />
      ) : (
        <div className="mt-5 space-y-4 border-t border-line pt-4">
          {/* Only for this group, and only when a place is open in it. */}
          <ReplacementVacancies
            groupId={group.id}
            onJoined={onReplacementJoined}
          />

          <div>
          <label
            htmlFor={`quantity-${group.id}`}
            className="mb-2 block text-sm font-semibold text-text"
          >
            Number of units
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Decrease units"
              disabled={!validUnits || units <= 1}
              onClick={() => setUnits(units - 1)}
              className={stepperButton}
            >
              <Minus size={18} />
            </button>

            <input
              id={`quantity-${group.id}`}
              type="number"
              inputMode="numeric"
              min="1"
              max={maximum > 0 ? maximum : undefined}
              step="1"
              value={quantity}
              onChange={(event) =>
                onQuantityChange(group.id, event.target.value)
              }
              onBlur={() => setUnits(quantity)}
              className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-center text-base font-bold text-text outline-none focus:border-primary"
            />

            <button
              type="button"
              aria-label="Increase units"
              disabled={validUnits && units >= limit}
              onClick={() => setUnits((validUnits ? units : 0) + 1)}
              className={stepperButton}
            >
              <Plus size={18} />
            </button>
          </div>

          {!validUnits && quantity !== "" && (
            <p className="mt-2 text-xs font-semibold text-primary-dark">
              {Number.isFinite(limit)
                ? `Enter a quantity from 1 to ${limit}.`
                : "Enter a valid quantity."}
            </p>
          )}

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-text-muted">
                Your group purchase total
              </p>
              <p className="text-2xl font-extrabold text-primary-dark">
                {formatCurrency(total)}
              </p>
            </div>

            <button
              type="button"
              disabled={anyJoining || !validUnits}
              onClick={() => onJoin(group, units)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary-dark px-6 py-3.5 text-sm font-bold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {joining && <Loader2 size={17} className="animate-spin" />}
              {joining ? "Joining..." : "Join group"}
            </button>
          </div>
          </div>
        </div>
      )}
    </article>
  );
}

export default function ProductDetails() {
  const { id } = useParams();
  const { showToast } = useToast();
  const { celebrate } = useCelebration();
  const {
    byGroupId,
    byProductId,
    refresh: refreshStanding,
  } = useMyGroupStanding();

  const [product, setProduct] = useState(null);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [joiningGroupId, setJoiningGroupId] = useState(null);
  const [quantities, setQuantities] = useState({});

  const loadProductDetails = useCallback(
    async ({ silent = false } = {}) => {
      try {
        if (!silent) {
          setLoading(true);
          setError("");
        }

        const [productResponse, groupsResponse] = await Promise.all([
          memberService.getProduct(id),
          memberService.getGroups({
            product_id: id,
            status: "open",
            page: 1,
            limit: 100,
          }),
        ]);

        const fetchedProduct = productResponse?.data?.product;
        const fetchedGroups = groupsResponse?.data?.groups;

        if (!fetchedProduct) {
          throw new Error("Product information could not be loaded.");
        }

        setProduct(fetchedProduct);
        setGroups(Array.isArray(fetchedGroups) ? fetchedGroups : []);
      } catch (err) {
        if (!silent) {
          setError(
            getErrorMessage(
              err,
              "Unable to load product details. Please try again."
            )
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    setQuantities({});
    loadProductDetails();
  }, [loadProductDetails]);

  const handleQuantityChange = (groupId, value) => {
    setQuantities((previous) => ({ ...previous, [groupId]: value }));
  };

  const handleJoinGroup = async (group, quantity) => {
    setJoiningGroupId(group.id);

    try {
      // Checked before joining, so we know if this is the member's first group.
      let isFirstGroup = false;

      try {
        const mine = await memberService.getMyMemberships();
        isFirstGroup = (mine?.data?.memberships || []).length === 0;
      } catch {
        isFirstGroup = false;
      }

      const response = await memberService.joinGroup(group.id, quantity);

      setQuantities((previous) => ({ ...previous, [group.id]: "1" }));

      if (isFirstGroup) {
        const membershipId =
          response?.data?.membership?.id ?? response?.data?.id ?? null;

        celebrate("first_group", {
          groupName: group.name,
          actionTo: membershipId
            ? `/member/contributions?membership_id=${membershipId}`
            : "/member/contributions",
        });
      } else {
        showToast(`You have successfully joined "${group.name}".`, "success");
      }

      // Refresh quietly so the card flips to "Joined" and the group list
      // reflects the new membership.
      await Promise.all([
        refreshStanding({ silent: true }),
        loadProductDetails({ silent: true }),
      ]);
    } catch (err) {
      showToast(
        getErrorMessage(err, "Unable to join this group. Please try again."),
        "error"
      );
    } finally {
      setJoiningGroupId(null);
    }
  };

  if (loading) return <DetailsSkeleton />;

  if (error) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Link
          to="/member/browse"
          className="inline-flex items-center gap-2 text-sm font-semibold text-text-muted transition hover:text-primary"
        >
          <ArrowLeft size={18} />
          Back to products
        </Link>

        <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
          <AlertCircle size={28} className="text-red-600" />
          <p className="text-sm font-semibold text-red-700">{error}</p>
          <button
            type="button"
            onClick={() => loadProductDetails()}
            className="inline-flex items-center gap-2 rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90"
          >
            <RefreshCw size={16} />
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!product) return null;

  const bestSaving = groups.reduce((best, group) => {
    const regular = Number(group.regular_price || product.regular_price || 0);
    const bulk = Number(group.bulk_price || 0);
    if (regular <= 0 || bulk <= 0 || bulk >= regular) return best;
    return Math.max(best, Math.round(((regular - bulk) / regular) * 100));
  }, 0);

  const productStanding = byProductId.get(String(id));

  return (
    <div className="space-y-6 lg:space-y-8">
      <style>{STYLES}</style>

      <Link
        to="/member/browse"
        className="inline-flex items-center gap-2 text-sm font-semibold text-text-muted transition hover:text-primary"
      >
        <ArrowLeft size={18} />
        Back to products
      </Link>

      <section className="pd-rise grid gap-5 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6 md:grid-cols-2 md:gap-8">
        <div className="aspect-square overflow-hidden rounded-2xl md:aspect-auto md:min-h-[360px] md:border md:border-line md:bg-white">
          <ProductImage product={product} />
        </div>

        <div className="flex flex-col justify-center">
          <span className="mb-3 w-fit rounded-full bg-blush px-3 py-1 text-xs font-bold text-primary-dark">
            {product.category || "Product"}
          </span>

          <h1 className="break-words text-2xl font-extrabold text-text sm:text-3xl">
            {product.name}
          </h1>

          {productStanding && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-green-600 px-3 py-1 text-xs font-bold text-white">
                <CheckCircle2 size={14} />
                Joined
              </span>
              <PaymentBadge state={productStanding.state} />
              <span className="text-xs font-semibold text-text-muted">
                Paid {formatCurrency(productStanding.submitted)} of{" "}
                {formatCurrency(productStanding.due)}
              </span>
            </div>
          )}

          <div className="mt-4">
            <p className="text-xs font-semibold text-text-muted">
              Regular price
            </p>
            <p className="mt-1 text-3xl font-extrabold text-primary-dark">
              {formatCurrency(product.regular_price)}
            </p>
            <p className="mt-1 text-sm text-text-muted">
              Per {product.unit || "unit"}
            </p>
          </div>

          {product.description && (
            <p className="mt-4 whitespace-pre-line text-sm leading-7 text-text-muted">
              {product.description}
            </p>
          )}

          <div className="mt-5 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
            <InfoTile icon={Package} label="Product unit" value={product.unit} />
            <InfoTile icon={Tag} label="SKU" value={product.sku} />
            <InfoTile
              icon={Users}
              label="Open groups"
              value={`${groups.length} available`}
            />
            <InfoTile
              icon={Target}
              label="Best group saving"
              value={bestSaving > 0 ? `Up to ${bestSaving}%` : "—"}
            />
          </div>
        </div>
      </section>

      <section className="space-y-5 rounded-2xl border border-white/50 bg-cream p-4 shadow-md sm:p-6">
        <SectionHeading
          title="Available purchasing groups"
          description="Join an open group to buy this product at a reduced price."
        />

        {groups.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-white px-5 py-12 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary">
              <Users size={26} />
            </span>
            <p className="font-bold text-text">No open groups available</p>
            <p className="max-w-sm text-sm text-text-muted">
              There are currently no open purchasing groups for this product.
              Please check back later.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {groups.map((group, index) => (
              <GroupCard
                key={group.id}
                group={group}
                product={product}
                index={index}
                standing={byGroupId.get(String(group.id)) || null}
                quantity={quantities[group.id] ?? "1"}
                joining={joiningGroupId === group.id}
                anyJoining={joiningGroupId !== null}
                onQuantityChange={handleQuantityChange}
                onJoin={handleJoinGroup}
                onReplacementJoined={() =>
                  Promise.all([
                    refreshStanding({ silent: true }),
                    loadProductDetails({ silent: true }),
                  ])
                }
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}