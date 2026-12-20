import { useCallback, useEffect, useState } from "react";
import { Clock, Loader2, Package, RefreshCw } from "lucide-react";

import withdrawalService from "../../services/withdrawalService";
import { useToast } from "../../context/ToastContext";

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));

const timeLeft = (deadline) => {
  if (!deadline) return "No deadline set";

  const ms = new Date(deadline).getTime() - Date.now();
  if (Number.isNaN(ms) || ms <= 0) return "Closing now";

  const days = Math.floor(ms / 86400000);
  if (days >= 1) return `${days} day${days === 1 ? "" : "s"} left`;

  const hours = Math.max(1, Math.floor(ms / 3600000));
  return `${hours} hour${hours === 1 ? "" : "s"} left`;
};

// Places left by a member who is withdrawing. Taking one over is a different
// action from joining a group: it fills the vacancy and settles the original
// withdrawal. The withdrawal id comes from the list, so nobody has to know it.
export default function ReplacementVacancies({
  groupId,
  productId,
  title = "A place is open in this group",
  onJoined,
}) {
  const { showToast } = useToast();
  const [vacancies, setVacancies] = useState([]);
  const [confirmId, setConfirmId] = useState(null);
  const [accepted, setAccepted] = useState(false);
  const [busyId, setBusyId] = useState(null);

  // Acceptance belongs to one vacancy at a time and is never carried over.
  const startConfirming = (id) => {
    setAccepted(false);
    setConfirmId(id);
  };

  const cancelConfirming = () => {
    setAccepted(false);
    setConfirmId(null);
  };

  const load = useCallback(async () => {
    try {
      const response = await withdrawalService.getVacancies({
        ...(groupId ? { group_id: groupId } : {}),
        ...(productId ? { product_id: productId } : {}),
      });
      setVacancies(response?.data?.vacancies || []);
    } catch {
      // A failed lookup must not break the page it sits on.
      setVacancies([]);
    }
  }, [groupId, productId]);

  useEffect(() => {
    load();
  }, [load]);

  const join = async (vacancy) => {
    // The member must have ticked the box themselves.
    if (!accepted) return;

    setBusyId(vacancy.withdrawal_id);

    try {
      const response = await withdrawalService.joinAsReplacement(
        vacancy.withdrawal_id,
        accepted
      );

      showToast(
        response?.message || "You have joined as a replacement member.",
        "success"
      );
      cancelConfirming();
      await load();
      if (onJoined) await onJoined(response?.data);
    } catch (error) {
      showToast(
        error?.response?.data?.message ||
          "Unable to take this place. Please try again.",
        "error"
      );
      // Someone else may have taken it, so show the current list.
      cancelConfirming();
      await load();
    } finally {
      setBusyId(null);
    }
  };

  if (vacancies.length === 0) return null;

  return (
    <section className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-amber-900">
            <RefreshCw size={18} />
            {title}
          </h2>
          <p className="mt-1 text-sm text-amber-800">
            A member has left this group. Take over their units and the group
            stays complete. You pay the amount shown, at the group price.
          </p>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {vacancies.map((vacancy) => {
          const busy = busyId === vacancy.withdrawal_id;
          const confirming = confirmId === vacancy.withdrawal_id;

          return (
            <article
              key={vacancy.withdrawal_id}
              className="space-y-3 rounded-xl border border-amber-200 bg-white p-4"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blush text-primary">
                  <Package size={19} />
                </span>
                <div className="min-w-0">
                  <h3 className="break-words font-extrabold text-text">
                    {vacancy.group.name}
                  </h3>
                  <p className="break-words text-xs text-text-muted">
                    {vacancy.product?.name || "Product"}
                    {vacancy.group.leader_name
                      ? ` · Led by ${vacancy.group.leader_name}`
                      : ""}
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs font-semibold text-text-muted">
                    Units to take over
                  </dt>
                  <dd className="font-bold text-text">
                    {vacancy.quantity} {vacancy.product?.unit || "unit(s)"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-text-muted">
                    Amount you will owe
                  </dt>
                  <dd className="font-bold text-primary-dark">
                    {formatCurrency(vacancy.amount_due)}
                  </dd>
                </div>
              </dl>

              <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                <Clock size={13} />
                {timeLeft(vacancy.replacement_deadline)}
              </p>

              {!vacancy.eligible ? (
                <p className="rounded-lg bg-gray-100 p-3 text-xs font-semibold text-text-muted">
                  {vacancy.reason}
                </p>
              ) : confirming ? (
                <div className="space-y-2">
                  <p className="text-xs text-text-muted">
                    You will become an active member of this group and owe{" "}
                    {formatCurrency(vacancy.amount_due)}.
                  </p>
                  <label className="flex cursor-pointer items-start gap-2 text-xs text-text">
                    <input
                      type="checkbox"
                      checked={accepted}
                      onChange={(event) => setAccepted(event.target.checked)}
                      disabled={busy}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-primary-dark"
                    />
                    <span>
                      I accept the terms of this group, including paying{" "}
                      {formatCurrency(vacancy.amount_due)} for the{" "}
                      {vacancy.quantity} unit(s) I am taking over.
                    </span>
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy || !accepted}
                      onClick={() => join(vacancy)}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary-dark px-4 py-3 text-sm font-bold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {busy && <Loader2 size={16} className="animate-spin" />}
                      {busy ? "Joining..." : "Confirm"}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={cancelConfirming}
                      className="rounded-xl border border-line px-4 py-3 text-sm font-semibold text-text hover:bg-cream disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => startConfirming(vacancy.withdrawal_id)}
                  className="inline-flex w-full items-center justify-center rounded-xl bg-primary-dark px-4 py-3 text-sm font-bold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Join as replacement
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}