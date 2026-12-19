import { CheckCircle2, Clock, Wallet } from "lucide-react";

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));

const BADGES = {
  paid: {
    label: "Paid",
    icon: CheckCircle2,
    className: "bg-green-100 text-green-700",
  },
  submitted: {
    label: "Awaiting confirmation",
    icon: Clock,
    className: "bg-amber-100 text-amber-700",
  },
  partial: {
    label: "Part paid",
    icon: Wallet,
    className: "bg-blue-100 text-blue-700",
  },
  unpaid: {
    label: "Not paid yet",
    icon: Wallet,
    className: "bg-gray-100 text-gray-600",
  },
};

export function PaymentBadge({ state }) {
  const badge = BADGES[state] || BADGES.unpaid;
  const Icon = badge.icon;

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${badge.className}`}
    >
      <Icon size={13} />
      {badge.label}
    </span>
  );
}

// Bar showing how much of the amount due has been paid.
export function PaymentProgress({ standing }) {
  const { due, confirmed, pending, submitted } = standing;

  const percent = (value) =>
    due > 0 ? Math.min(100, Math.round((value / due) * 100)) : 0;

  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-xs font-semibold text-text-muted">
        <span>
          Paid {formatCurrency(submitted)} of {formatCurrency(due)}
        </span>
        <span>{percent(submitted)}%</span>
      </div>

      <div className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-blush">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-amber-400 transition-all duration-500"
          style={{ width: `${percent(submitted)}%` }}
        />
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-primary-dark transition-all duration-500"
          style={{ width: `${percent(confirmed)}%` }}
        />
      </div>

      {pending > 0 && (
        <p className="mt-1.5 text-xs text-amber-700">
          {formatCurrency(pending)} awaiting confirmation
        </p>
      )}
    </div>
  );
}