// Roles that already manage a refund bank account (they have the Withdrawals
// page). Other roles do not see the Bank Details tab.
export const BANK_ROLES = ["member", "group_leader"];

export const normalizeRole = (role) =>
  String(role || "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

export const canManageBank = (user) =>
  BANK_ROLES.includes(normalizeRole(user?.role));

export const formatRole = (role) => normalizeRole(role).replaceAll("_", " ");

export const formatDate = (value) => {
  const date = value ? new Date(value) : null;

  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("en-NG", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
};

// Shared look for the three account pages.
export const accountCard =
  "rounded-2xl border border-line bg-cream p-5 shadow-sm sm:p-6";

export const fieldLabel = "mb-1.5 block text-sm font-semibold text-text";

export const fieldInput =
  "w-full rounded-xl border border-line bg-white px-4 py-3 text-base outline-none transition placeholder:text-stone-400 focus:border-primary-dark focus:ring-4 focus:ring-primary/10 disabled:cursor-not-allowed disabled:opacity-60";

export const primaryButton =
  "inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary-dark px-6 text-sm font-bold text-white shadow-sm transition hover:bg-sidebar active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60";

export const secondaryButton =
  "inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-line bg-white px-6 text-sm font-bold text-primary-dark transition hover:bg-[#f3e8e1] disabled:cursor-not-allowed disabled:opacity-60";