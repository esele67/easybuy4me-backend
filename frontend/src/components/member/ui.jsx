import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

const CARD_PADDING = {
  none: "p-0",
  sm: "p-3 sm:p-4",
  md: "p-4 sm:p-5",
  lg: "p-5 sm:p-6",
};

// Member cards: white, no outline, a barely-there shadow (native look).
// Defined here so the shared Card used by the admin screens stays unchanged.
export function Card({
  children,
  title,
  description,
  actions,
  padding = "md",
  className = "",
  ...props
}) {
  const ownPadding = /(^|\s)p-/.test(className);

  return (
    <div
      className={`min-w-0 rounded-2xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)] ${
        ownPadding ? "" : CARD_PADDING[padding] || CARD_PADDING.md
      } ${className}`}
      {...props}
    >
      {(title || description || actions) && (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h3 className="text-base font-bold">{title}</h3>}
            {description && (
              <p className="mt-1 text-sm text-text-muted">{description}</p>
            )}
          </div>
          {actions && <div className="shrink-0">{actions}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

// Mobile patterns used here:
// - press feedback (active:) instead of hover
// - 44px minimum touch targets
// - iOS-style inset list rows with a divider that starts after the icon
// - section headers stay on one line: title left, "See all" right

// --------------------------------------------------
// PAGE HEADING
// --------------------------------------------------

export function PageHeading({ title, subtitle, action }) {
  // On phones the app bar already shows the screen title, so the page only
  // adds its subtitle. The title and the action button are for desktop.
  return (
    <div
      className={`mb-4 items-end justify-between gap-3 lg:mb-5 lg:flex ${
        subtitle ? "flex" : "hidden"
      }`}
    >
      <div className="min-w-0">
        <h1 className="hidden text-2xl font-extrabold tracking-tight text-text lg:block">
          {title}
        </h1>

        {subtitle && (
          <p className="text-sm text-text-muted lg:mt-1">{subtitle}</p>
        )}
      </div>

      {action && <div className="hidden shrink-0 lg:block">{action}</div>}
    </div>
  );
}

// --------------------------------------------------
// PILL
// --------------------------------------------------

const tones = {
  green: "bg-green-50 text-green-700",
  gray: "bg-gray-100 text-gray-600",
  amber: "bg-amber-50 text-amber-700",
  red: "bg-red-50 text-red-700",
  blue: "bg-blue-50 text-blue-700",
  purple: "bg-purple-50 text-purple-700",
  brand: "bg-blush text-primary-dark",
};

export function Pill({ children, tone = "gray", className = "" }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${
        tones[tone] || tones.gray
      } ${className}`}
    >
      {children}
    </span>
  );
}

// --------------------------------------------------
// STATUS PILL
// --------------------------------------------------

const statusTones = {
  paid: "green",
  confirmed: "green",
  completed: "green",
  received: "green",
  delivered: "green",
  approved: "green",
  success: "green",
  active: "green",

  pending: "amber",
  processing: "amber",
  awaiting_confirmation: "amber",
  awaiting_confirmation_payment: "amber",

  unpaid: "red",
  rejected: "red",
  failed: "red",
  cancelled: "red",
  overdue: "red",

  shipped: "purple",
  refunded: "blue",
  partial: "blue",
  partially_paid: "blue",
};

export function StatusPill({ status, label, className = "" }) {
  const normalized = String(status || "unknown")
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  const tone = statusTones[normalized] || "gray";

  const displayLabel =
    label ||
    String(status || "Unknown")
      .replace(/[_-]+/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());

  return (
    <Pill tone={tone} className={className}>
      {displayLabel}
    </Pill>
  );
}

// --------------------------------------------------
// EMPTY STATE
// --------------------------------------------------

export function EmptyState({
  icon: Icon,
  title,
  message,
  action,
  className = "",
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center px-6 py-10 text-center ${className}`}
    >
      {Icon && (
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-blush text-primary-dark">
          <Icon size={28} />
        </div>
      )}

      {title && (
        <h3 className="text-lg font-extrabold text-text">{title}</h3>
      )}

      {message && (
        <p className="mt-1.5 max-w-xs text-sm leading-6 text-text-muted">
          {message}
        </p>
      )}

      {action?.label && action?.to && (
        <Link
          to={action.to}
          className="mt-5 inline-flex h-12 items-center justify-center rounded-2xl bg-primary-dark px-6 text-sm font-bold text-white transition active:scale-[0.98] active:opacity-90"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}

// --------------------------------------------------
// ERROR BANNER
// --------------------------------------------------

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 rounded-2xl bg-red-50 p-4"
    >
      <p className="min-w-0 text-sm font-medium text-red-700">{message}</p>

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="h-10 shrink-0 rounded-xl bg-white px-4 text-sm font-bold text-red-700 transition active:bg-red-100"
        >
          Retry
        </button>
      )}
    </div>
  );
}

// --------------------------------------------------
// ICON TILE
// --------------------------------------------------

export function IconTile({
  icon: Icon,
  tone = "brand",
  color,
  size = "h-11 w-11",
  className = "",
}) {
  const colors = {
    brand: "bg-blush text-primary-dark",
    green: "bg-green-50 text-green-700",
    blue: "bg-blue-50 text-blue-700",
    amber: "bg-amber-50 text-amber-700",
    red: "bg-red-50 text-red-700",
    gray: "bg-gray-100 text-gray-600",
    purple: "bg-purple-50 text-purple-700",
  };

  const selectedTone = color || tone;

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-xl ${
        colors[selectedTone] || colors.brand
      } ${size} ${className}`}
    >
      {Icon && <Icon size={22} />}
    </div>
  );
}

// --------------------------------------------------
// SECTION HEADER
// --------------------------------------------------

export function SectionHeader({
  title,
  subtitle,
  action,
  to,
  linkLabel = "See all",
  className = "",
}) {
  return (
    <div className={`mb-2.5 flex items-end justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        {title && (
          <h2 className="text-xl font-extrabold tracking-tight text-text">
            {title}
          </h2>
        )}

        {subtitle && (
          <p className="mt-0.5 text-[13px] text-text-muted">{subtitle}</p>
        )}
      </div>

      {action && <div className="shrink-0">{action}</div>}

      {!action && to && (
        <Link
          to={to}
          className="-mr-1 flex h-9 shrink-0 items-center gap-0.5 px-1 text-sm font-semibold text-primary-dark transition-opacity active:opacity-50"
        >
          {linkLabel}
          <ChevronRight size={16} />
        </Link>
      )}
    </div>
  );
}

// --------------------------------------------------
// ROW GROUP  (inset grouped list)
// --------------------------------------------------

export function RowGroup({ children, className = "" }) {
  return (
    <div
      className={`overflow-hidden rounded-2xl bg-white px-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ${className}`}
    >
      {children}
    </div>
  );
}

// --------------------------------------------------
// LIST ROW
// --------------------------------------------------

export function ListRow({
  icon: Icon,
  leading,
  title,
  subtitle,
  value,
  action,
  trailing,
  to,
  onClick,
  chevron = true,
  className = "",
}) {
  const interactive = Boolean(to || onClick);

  const content = (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {leading}

        {!leading && Icon && <IconTile icon={Icon} />}

        <div className="min-w-0 flex-1">
          {title && (
            <p className="truncate text-[15px] font-semibold text-text">
              {title}
            </p>
          )}

          {subtitle && (
            <p className="mt-0.5 truncate text-[13px] text-text-muted">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {value !== undefined && value !== null && (
          <span className="text-sm font-bold text-text">{value}</span>
        )}

        {trailing}
        {action}

        {chevron && interactive && (
          <ChevronRight size={18} className="text-gray-300" />
        )}
      </div>
    </>
  );

  // Rows are at least 56px tall; the row gets a grey flash while pressed and
  // a hairline divider between rows (none after the last one).
  const baseClass = `-mx-4 flex min-h-14 w-[calc(100%+2rem)] items-center justify-between gap-3 border-b border-line/70 px-4 py-2.5 last:border-b-0 ${className}`;
  const pressClass =
    "text-left transition-colors [-webkit-tap-highlight-color:transparent] active:bg-black/5";

  if (to) {
    return (
      <Link to={to} className={`${baseClass} ${pressClass}`}>
        {content}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${baseClass} ${pressClass}`}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}

// --------------------------------------------------
// PRODUCT PHOTO
// --------------------------------------------------

export function ProductPhoto({
  src,
  image,
  name = "Product",
  alt,
  size,
  fit = "cover",
  className = "",
}) {
  const imageUrl = src || image;
  const hasOwnSize = /(^|\s)(h|w|size|aspect)-/.test(className);
  const sizeClass = size !== undefined ? size : hasOwnSize ? "" : "h-14 w-14";

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#f7f2ec] ${sizeClass} ${className}`}
    >
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={alt || name}
          className={
            fit === "contain"
              ? "img-blend h-full w-full object-contain p-2"
              : "h-full w-full object-cover"
          }
          loading="lazy"
        />
      ) : (
        <span className="text-xs font-bold text-text-muted">
          {name?.charAt(0)?.toUpperCase() || "P"}
        </span>
      )}
    </div>
  );
}

// --------------------------------------------------
// PROGRESS BAR
// --------------------------------------------------

export function ProgressBar({
  confirmed = 0,
  pending = 0,
  variant = "default",
  className = "",
}) {
  const confirmedWidth = Math.max(0, Math.min(100, Number(confirmed) || 0));
  const pendingWidth = Math.max(
    0,
    Math.min(100 - confirmedWidth, Number(pending) || 0)
  );

  const light = variant === "light";

  return (
    <div
      className={`flex h-2 w-full overflow-hidden rounded-full ${
        light ? "bg-[#fff]/20" : "bg-gray-100"
      } ${className}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(confirmedWidth + pendingWidth)}
    >
      <div
        className={`h-full rounded-l-full transition-all ${
          light ? "bg-[#fff]" : "bg-green-500"
        }`}
        style={{ width: `${confirmedWidth}%` }}
      />

      <div
        className={`h-full transition-all ${
          light ? "bg-[#fff]/50" : "bg-amber-400"
        }`}
        style={{ width: `${pendingWidth}%` }}
      />
    </div>
  );
}