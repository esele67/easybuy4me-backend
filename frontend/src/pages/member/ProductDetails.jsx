// pages/member/ProductDetails.jsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  Loader2,
  Package,
  Plus,
  Target,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";

import memberService from "../../services/memberService";
import groupLeaderService from "../../services/groupLeaderService";
import { TermsList } from "../../components/group-leader/GroupTerms";
import { useToast } from "../../context/ToastContext";
import { useCelebration } from "../../context/CelebrationContext";
import Modal from "../../components/ui/Modal";
import Skeleton from "../../components/ui/Skeleton";
import { PaymentBadge } from "../../components/groups/PaymentStatus";
import ReplacementVacancies from "../../components/groups/ReplacementVacancies";
import useMyGroupStanding from "../../hooks/useMyGroupStanding";
import {
  EmptyState,
  ErrorBanner,
  Pill,
  ProgressBar,
  SectionHeader,
  StatusPill,
} from "../../components/member/ui";
import {
  Field,
  Stepper,
  primaryButtonClass,
  secondaryButtonClass,
} from "../../components/member/controls";
import { formatDate, money } from "../../utils/memberFormat";

const CARD = "shadow-[0_1px_2px_rgba(0,0,0,0.05)]";

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.message || error?.message || fallback;

const savingOf = (group, product) => {
  const regular = Number(group.regular_price || product.regular_price || 0);
  const bulk = Number(group.bulk_price || 0);

  return regular > 0 && bulk > 0 && bulk < regular
    ? Math.round(((regular - bulk) / regular) * 100)
    : 0;
};

const percent = (value, total) =>
  total > 0 ? Math.min(100, (value / total) * 100) : 0;

// ---------------------------------------------------------------------------
// Background removal
// Turns the white / near-white background around a product photo transparent,
// so the real image stands on the page without a box. Only background that is
// connected to the image edges is removed, so white parts inside the product
// are kept. Results are cached per image URL.
// ---------------------------------------------------------------------------
const cutoutCache = new Map();

function removeLightBackground(src) {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";

    img.onerror = () => reject(new Error("Image could not be loaded."));

    img.onload = () => {
      try {
        const scale = Math.min(
          1,
          900 / Math.max(img.naturalWidth, img.naturalHeight)
        );
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;

        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, w, h);

        const imageData = ctx.getImageData(0, 0, w, h);
        const px = imageData.data;

        // Already has a transparent background, nothing to remove.
        if (px[3] < 250) {
          resolve(src);
          return;
        }

        const isLight = (pixel) => {
          const o = pixel * 4;
          const r = px[o];
          const g = px[o + 1];
          const b = px[o + 2];
          const min = Math.min(r, g, b);
          const max = Math.max(r, g, b);
          return px[o + 3] > 200 && min >= 228 && max - min <= 24;
        };

        const removed = new Uint8Array(w * h);
        const stack = [];

        const seed = (pixel) => {
          if (!removed[pixel] && isLight(pixel)) {
            removed[pixel] = 1;
            stack.push(pixel);
          }
        };

        for (let x = 0; x < w; x += 1) {
          seed(x);
          seed((h - 1) * w + x);
        }
        for (let y = 0; y < h; y += 1) {
          seed(y * w);
          seed(y * w + (w - 1));
        }

        // Flood fill inwards from the edges through light pixels.
        while (stack.length) {
          const pixel = stack.pop();
          const x = pixel % w;
          const y = (pixel - x) / w;

          if (x > 0) seed(pixel - 1);
          if (x < w - 1) seed(pixel + 1);
          if (y > 0) seed(pixel - w);
          if (y < h - 1) seed(pixel + w);
        }

        if (!removed.some(Boolean)) {
          resolve(src);
          return;
        }

        for (let pixel = 0; pixel < w * h; pixel += 1) {
          const o = pixel * 4;

          if (removed[pixel]) {
            px[o + 3] = 0;
            continue;
          }

          // Soften the outline so no white halo is left around the product.
          const x = pixel % w;
          const y = (pixel - x) / w;
          const touchesRemoved =
            (x > 0 && removed[pixel - 1]) ||
            (x < w - 1 && removed[pixel + 1]) ||
            (y > 0 && removed[pixel - w]) ||
            (y < h - 1 && removed[pixel + w]);

          if (touchesRemoved) {
            const lightness = Math.min(px[o], px[o + 1], px[o + 2]);
            if (lightness > 200) {
              const alpha = Math.max(0, Math.min(1, (235 - lightness) / 35));
              px[o + 3] = Math.round(alpha * 255);
            }
          }
        }

        ctx.putImageData(imageData, 0, 0);
        resolve(canvas.toDataURL("image/png"));
      } catch (err) {
        // Most often the image host does not allow reading the pixels (CORS).
        reject(err);
      }
    };

    img.src = src;
  });
}

// The product picture standing on its own: no card, no white box, no effects
// on the image itself. It floats gently and tilts slightly when touched.
function HeroImage({ product }) {
  const image = product.image_url;
  const stageRef = useRef(null);
  const [brokenSrc, setBrokenSrc] = useState("");
  const [cutout, setCutout] = useState(() => cutoutCache.get(image) || "");
  const [status, setStatus] = useState(() =>
    cutoutCache.has(image) ? "ready" : "working"
  );

  useEffect(() => {
    if (!image) return undefined;

    if (cutoutCache.has(image)) {
      setCutout(cutoutCache.get(image));
      setStatus("ready");
      return undefined;
    }

    let cancelled = false;
    setStatus("working");
    setCutout("");

    removeLightBackground(image)
      .then((result) => {
        if (cancelled) return;
        cutoutCache.set(image, result);
        setCutout(result);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("failed");
      });

    return () => {
      cancelled = true;
    };
  }, [image]);

  const handleMove = (event) => {
    const stage = stageRef.current;
    if (!stage) return;

    const rect = stage.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;

    stage.style.setProperty("--tx", `${(-y * 10).toFixed(2)}deg`);
    stage.style.setProperty("--ty", `${(x * 14).toFixed(2)}deg`);
  };

  const handleLeave = () => {
    const stage = stageRef.current;
    if (!stage) return;

    stage.style.setProperty("--tx", "0deg");
    stage.style.setProperty("--ty", "0deg");
  };

  const hasImage = image && image !== brokenSrc;

  if (!hasImage) {
    return (
      <div className="mx-auto flex aspect-square w-full max-w-sm items-center justify-center">
        <div className="flex h-full w-full items-center justify-center rounded-3xl bg-blush text-primary">
          <Package size={72} strokeWidth={1.3} />
        </div>
      </div>
    );
  }

  const ready = status === "ready";
  const failed = status === "failed";

  return (
    <div
      ref={stageRef}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      onPointerUp={handleLeave}
      className="mx-auto aspect-square w-full max-w-sm touch-pan-y select-none"
    >
      <style>{`
        @keyframes pd-float {
          0%, 100% {
            transform: perspective(900px) rotateX(var(--tx, 0deg)) rotateY(var(--ty, 0deg)) translateY(0);
          }
          50% {
            transform: perspective(900px) rotateX(var(--tx, 0deg)) rotateY(var(--ty, 0deg)) translateY(-8px);
          }
        }
        .pd-float {
          transform: perspective(900px) rotateX(var(--tx, 0deg)) rotateY(var(--ty, 0deg));
        }
        @media (prefers-reduced-motion: no-preference) {
          .pd-float { animation: pd-float 6s ease-in-out infinite; }
        }
      `}</style>

      <img
        src={ready ? cutout : image}
        alt={product.name}
        draggable={false}
        onError={() => setBrokenSrc(image)}
        className={`pd-float h-full w-full object-contain p-3 transition-opacity duration-300 ${
          ready || failed ? "opacity-100" : "opacity-0"
        } ${failed ? "rounded-3xl" : ""}`}
        style={
          ready
            ? { filter: "drop-shadow(0 16px 18px rgba(0,0,0,0.4))" }
            : undefined
        }
      />
    </div>
  );
}

// A label on the left, its value on the right, a thin line between rows.
function DetailRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <dt className="text-sm text-text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-right text-sm font-bold text-text">
        {value || "Not specified"}
      </dd>
    </div>
  );
}

function Fact({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blush text-primary">
        <Icon size={17} />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-text-muted">{label}</p>
        <p className="break-words text-sm font-bold text-text">
          {value || "Not specified"}
        </p>
      </div>
    </div>
  );
}

function DetailsSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="mx-auto aspect-square w-full max-w-sm rounded-3xl" />
      <Skeleton className="h-8 w-3/4" />
      <Skeleton className="h-10 w-1/2" />
      <Skeleton className="h-24 w-full rounded-2xl" />
      <Skeleton className="h-72 w-full rounded-2xl" />
    </div>
  );
}

// What a member sees on a group they have already joined.
function JoinedPanel({ standing, product, base }) {
  const { membership, state, due, confirmed, pending, submitted } = standing;
  const settled = state === "paid" || state === "submitted";

  let actionLabel = "Make a payment";
  if (settled) actionLabel = "View payments";
  else if (state === "partial") actionLabel = "Pay balance";

  return (
    <div className="mt-4 rounded-2xl bg-green-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-extrabold text-green-700">
          <CheckCircle2 size={18} />
          You've joined this group
        </p>
        <PaymentBadge state={state} />
      </div>

      <p className="mt-2 text-sm text-text-muted">
        {membership.quantity || 0} {product.unit || "unit(s)"} ·{" "}
        {money(submitted)} of {money(due)} paid
      </p>

      <div className="mt-3">
        <ProgressBar
          confirmed={percent(confirmed, due)}
          pending={percent(pending, due)}
        />
      </div>

      <Link
        to={`${base}/contributions?membership_id=${membership.id}`}
        className={`mt-4 w-full ${
          settled ? secondaryButtonClass : primaryButtonClass
        }`}
      >
        <Wallet size={17} />
        {actionLabel}
      </Link>
    </div>
  );
}

// Purchasing groups stay in cards.
function GroupCard({
  group,
  product,
  standing,
  base,
  onJoin,
  onReplacementJoined,
}) {
  const maximum = Number(group.max_units_per_member);
  const regularPrice = Number(group.regular_price || product.regular_price || 0);
  const bulkPrice = Number(group.bulk_price || 0);
  const saving = savingOf(group, product);

  return (
    <article
      className={`min-w-0 rounded-2xl bg-white p-4 sm:p-5 ${CARD} ${
        standing ? "ring-2 ring-green-400/60" : ""
      }`}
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
          {standing && <Pill tone="green">Joined</Pill>}
          <StatusPill status={group.status || "open"} />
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
            {money(bulkPrice)}
          </p>
          {regularPrice > 0 && (
            <p className="mt-2 text-xs text-white/70 line-through">
              {money(regularPrice)}
            </p>
          )}
        </div>
        {saving > 0 && (
          <span className="shrink-0 rounded-full bg-[#fff] px-3 py-1 text-xs font-extrabold text-[#6d0203]">
            Save {saving}%
          </span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4">
        <Fact
          icon={Target}
          label="Target quantity"
          value={`${group.target_quantity ?? 0} units`}
        />
        <Fact
          icon={Users}
          label="Max per member"
          value={maximum > 0 ? `${maximum} units` : "No limit"}
        />
        <Fact
          icon={CalendarDays}
          label="Expected delivery"
          value={formatDate(group.expected_delivery_date, "Not set")}
        />
        <Fact
          icon={Clock}
          label="Payment deadline"
          value={formatDate(group.payment_deadline, "Not set")}
        />
      </div>

      {standing ? (
        <JoinedPanel standing={standing} product={product} base={base} />
      ) : (
        <div className="mt-5 space-y-4 border-t border-line pt-4">
          {/* Only for this group, and only when a place is open in it. */}
          <ReplacementVacancies
            groupId={group.id}
            onJoined={onReplacementJoined}
          />

          <button
            type="button"
            onClick={() => onJoin(group)}
            className={`w-full ${primaryButtonClass}`}
          >
            Join this group
          </button>
        </div>
      )}
    </article>
  );
}

// Bottom sheet on phones, centred dialog on larger screens.
function JoinSheet({ group, product, joining, onClose, onConfirm }) {
  const [quantity, setQuantity] = useState("1");
  const [terms, setTerms] = useState(null);
  const [termsError, setTermsError] = useState("");
  const [agreed, setAgreed] = useState(false);

  // The member reads the terms before joining, and the version they read is
  // the version recorded as accepted.
  useEffect(() => {
    let active = true;

    groupLeaderService
      .getTerms(group.id)
      .then((response) => active && setTerms(response.data))
      .catch(
        (err) =>
          active &&
          setTermsError(getErrorMessage(err, "The group terms could not be loaded."))
      );

    return () => {
      active = false;
    };
  }, [group.id]);

  const maximum = Number(group.max_units_per_member);
  const limit = maximum > 0 ? maximum : Infinity;
  const bulkPrice = Number(group.bulk_price || 0);

  const units = Number(quantity);
  const valid = Number.isInteger(units) && units >= 1 && units <= limit;
  const total = valid ? bulkPrice * units : 0;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Join ${group.name}`}
      description={product.name}
      size="sm"
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3 rounded-xl bg-cream p-3">
          <span className="text-sm text-text-muted">Group price per unit</span>
          <span className="text-base font-extrabold text-text">
            {money(bulkPrice)}
          </span>
        </div>

        <Field
          label="Number of units"
          htmlFor="join-quantity"
          hint={maximum > 0 ? `up to ${maximum}` : undefined}
          error={
            !valid && quantity !== ""
              ? Number.isFinite(limit)
                ? `Enter a quantity from 1 to ${limit}.`
                : "Enter a valid quantity."
              : ""
          }
        >
          <Stepper
            id="join-quantity"
            value={quantity}
            onChange={setQuantity}
            max={limit}
          />
        </Field>

        <div>
          <p className="text-xs font-semibold text-text-muted">
            Your group purchase total
          </p>
          <p className="text-3xl font-extrabold text-primary-dark">
            {money(total)}
          </p>
          <p className="mt-1 text-xs text-text-muted">
            You pay this through contributions. Each payment is verified by an
            admin.
          </p>
        </div>

        <div className="rounded-xl border border-line">
          <p className="px-4 pt-3 text-sm font-extrabold text-text">Group terms</p>
          {terms ? (
            <div className="max-h-56 overflow-y-auto">
              <TermsList terms={terms.terms} />
            </div>
          ) : (
            <p className="px-4 pb-3 pt-1 text-sm text-text-muted">
              {termsError || "Loading the terms..."}
            </p>
          )}
        </div>

        <label className="flex items-start gap-3 text-sm text-text">
          <input
            type="checkbox"
            checked={agreed}
            disabled={!terms}
            onChange={(event) => setAgreed(event.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-primary-dark"
          />
          I have read and accept these group terms.
        </label>

        <button
          type="button"
          disabled={joining || !valid || !terms || !agreed}
          onClick={() => onConfirm(group, units, terms.version)}
          className={`w-full ${primaryButtonClass}`}
        >
          {joining && <Loader2 size={17} className="animate-spin" />}
          {joining ? "Joining..." : "Confirm and join"}
        </button>
      </div>
    </Modal>
  );
}

export default function ProductDetails() {
  const { id } = useParams();
  const inLeaderArea = useLocation().pathname.startsWith("/group-leader");
  // Payments and browsing live under the area the person is currently in.
  const base = inLeaderArea ? "/group-leader" : "/member";
  const { showToast } = useToast();
  const { celebrate } = useCelebration();
  const groupsRef = useRef(null);
  const {
    byGroupId,
    byProductId,
    refresh: refreshStanding,
  } = useMyGroupStanding();

  const [product, setProduct] = useState(null);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [joinTarget, setJoinTarget] = useState(null);
  const [joining, setJoining] = useState(false);
  // The list of purchasing groups stays hidden until "View open groups" is tapped.
  const [showGroups, setShowGroups] = useState(false);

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
    setJoinTarget(null);
    setShowGroups(false);
    loadProductDetails();
  }, [loadProductDetails]);

  // Once the list is shown, bring it into view.
  useEffect(() => {
    if (!showGroups) return;

    const frame = requestAnimationFrame(() =>
      groupsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    );

    return () => cancelAnimationFrame(frame);
  }, [showGroups]);

  const handleJoinGroup = async (group, quantity, termsVersion) => {
    setJoining(true);

    try {
      // Checked before joining, so we know if this is the member's first group.
      let isFirstGroup = false;

      try {
        const mine = await memberService.getMyMemberships();
        isFirstGroup = (mine?.data?.memberships || []).length === 0;
      } catch {
        isFirstGroup = false;
      }

      const response = await memberService.joinGroup(group.id, quantity, termsVersion);
      setJoinTarget(null);

      const membershipId =
        response?.data?.membership?.id ?? response?.data?.id ?? null;

      const paymentsPage = membershipId
        ? `${base}/contributions?membership_id=${membershipId}`
        : `${base}/contributions`;

      if (isFirstGroup) {
        celebrate("first_group", {
          groupName: group.name,
          actionTo: paymentsPage,
        });
      } else if (inLeaderArea) {
        // Group leaders get the congratulations every time they join a group.
        celebrate("group_joined", {
          groupName: group.name,
          actionTo: paymentsPage,
        });
      } else {
        showToast(`You have successfully joined "${group.name}".`, "success");
      }

      // Refresh quietly so the card flips to "Joined".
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
      setJoining(false);
    }
  };

  const lowestPrice = useMemo(() => {
    const prices = groups
      .map((group) => Number(group.bulk_price || 0))
      .filter((price) => price > 0);

    return prices.length ? Math.min(...prices) : 0;
  }, [groups]);

  if (loading) return <DetailsSkeleton />;

  const backLink = (
    <Link
      to={`${base}/browse`}
      className="mb-4 hidden items-center gap-2 text-sm font-semibold text-text-muted transition hover:text-primary lg:inline-flex"
    >
      <ArrowLeft size={18} />
      Back to products
    </Link>
  );

  if (error) {
    return (
      <div className="mx-auto max-w-xl">
        {backLink}
        <ErrorBanner message={error} onRetry={() => loadProductDetails()} />
      </div>
    );
  }

  if (!product) return null;

  const bestSaving = groups.reduce(
    (best, group) => Math.max(best, savingOf(group, product)),
    0
  );
  const productStanding = byProductId.get(String(id));

  const toggleGroups = () => setShowGroups((open) => !open);

  return (
    <div>
      {backLink}

      <div className="space-y-6">
        {/* Picture and details sit straight on the page, no card around them */}
        <section className="md:grid md:grid-cols-2 md:items-center md:gap-10">
          <HeroImage product={product} />

          {/* On phones this layers up over the bottom of the product image */}
          <div className="relative z-10 -mt-10 md:mt-0">
            <Pill tone="brand" className="w-fit">
              {product.category || "Product"}
            </Pill>

            <h1 className="mt-3 break-words text-2xl font-extrabold leading-tight tracking-tight text-text sm:text-3xl">
              {product.name}
            </h1>

            {productStanding && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Pill tone="green">Joined</Pill>
                <PaymentBadge state={productStanding.state} />
                <span className="text-xs font-semibold text-text-muted">
                  Paid {money(productStanding.submitted)} of{" "}
                  {money(productStanding.due)}
                </span>
              </div>
            )}

            <div className="mt-4">
              {lowestPrice > 0 ? (
                <>
                  <p className="text-xs font-semibold text-text-muted">
                    Group price from
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="text-[30px] font-extrabold leading-none text-text">
                      {money(lowestPrice)}
                    </p>
                    {bestSaving > 0 && (
                      <Pill tone="green">Save up to {bestSaving}%</Pill>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm text-text-muted line-through">
                    {money(product.regular_price)}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs font-semibold text-text-muted">
                    Regular price
                  </p>
                  <p className="mt-1 text-[30px] font-extrabold leading-none text-text">
                    {money(product.regular_price)}
                  </p>
                </>
              )}
              <p className="mt-1 text-sm text-text-muted">
                Per {product.unit || "unit"}
              </p>
            </div>

            {product.description && (
              <>
                <h2 className="mt-6 text-base font-extrabold text-text">
                  Description
                </h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-text-muted">
                  {product.description}
                </p>
              </>
            )}

            <h2 className="mt-6 text-base font-extrabold text-text">
              Product details
            </h2>
            <dl className="mt-1 divide-y divide-line">
              <DetailRow label="Sold per" value={product.unit} />
              <DetailRow label="SKU" value={product.sku} />
            </dl>
          </div>
        </section>

        {/* Floats just above the bottom tabs on phones */}
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 lg:static">
          <button
            type="button"
            onClick={toggleGroups}
            aria-expanded={showGroups}
            className={`w-full shadow-lg shadow-primary-dark/25 lg:shadow-none ${primaryButtonClass}`}
          >
            <Users size={18} />
            {showGroups
              ? "Hide open groups"
              : groups.length > 0
                ? `View ${groups.length} open ${
                    groups.length === 1 ? "group" : "groups"
                  }`
                : "View groups"}
          </button>
        </div>

        {inLeaderArea && (
          <Link
            to={`/group-leader/create?product=${product.id}`}
            className={`w-full ${secondaryButtonClass}`}
          >
            <Plus size={18} />
            Request your own group for this product
          </Link>
        )}

        {showGroups && (
          <section ref={groupsRef} className="scroll-mt-24 lg:scroll-mt-28">
            <SectionHeader
              title="Available purchasing groups"
              subtitle="Join an open group to buy this product at a reduced price."
            />

            {groups.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No open groups available"
                message="There are currently no open purchasing groups for this product. Please check back later."
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {groups.map((group) => (
                  <GroupCard
                    key={group.id}
                    group={group}
                    product={product}
                    standing={byGroupId.get(String(group.id)) || null}
                    base={base}
                    onJoin={setJoinTarget}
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
        )}
      </div>

      {joinTarget && (
        <JoinSheet
          key={joinTarget.id}
          group={joinTarget}
          product={product}
          joining={joining}
          onClose={() => !joining && setJoinTarget(null)}
          onConfirm={handleJoinGroup}
        />
      )}
    </div>
  );
}