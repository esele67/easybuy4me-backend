import { useCallback, useEffect, useState } from "react";
import { Image as ImageIcon, Loader2, X } from "lucide-react";

import groupLeaderService from "../../services/groupLeaderService";
import { useToast } from "../../context/ToastContext";

const inputClass =
  "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary";

const naira = (amount) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 2 }).format(
    Number(amount || 0)
  );

const dateText = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })
    : "Not set";

function Thumb({ product }) {
  return product?.image_url ? (
    <img src={product.image_url} alt="" className="h-12 w-12 shrink-0 rounded-xl border border-line object-cover" />
  ) : (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blush text-primary">
      <ImageIcon size={20} />
    </span>
  );
}

function DecisionModal({ request, onClose, onDecided }) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [form, setForm] = useState({
    group_price: request.suggested_price ?? "",
    replacement_period_days: request.default_replacement_days,
    penalty_amount: 0,
    payment_deadline: request.payment_deadline || "",
    note: "",
  });

  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));
  const price = Number(form.group_price);
  const regular = Number(request.regular_price);
  const priceOk = price > 0 && price < regular;

  const run = async (action, success) => {
    setBusy(true);
    try {
      await action();
      showToast(success, "success");
      onDecided();
      onClose();
    } catch (error) {
      showToast(error.response?.data?.message || "Unable to save the decision.", "error");
      setBusy(false);
    }
  };

  const approve = (event) => {
    event.preventDefault();
    run(
      () =>
        groupLeaderService.approveRequest(request.id, {
          group_price: price,
          replacement_period_days: Number(form.replacement_period_days),
          penalty_amount: Number(form.penalty_amount || 0),
          ...(form.payment_deadline && { payment_deadline: form.payment_deadline }),
          ...(form.note.trim() && { note: form.note.trim() }),
        }),
      "Group approved and opened to members."
    );
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-5"
      onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}
    >
      <div className="my-auto w-full max-w-xl overflow-hidden rounded-3xl border border-line bg-cream shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Thumb product={request.product} />
            <div className="min-w-0">
              <h2 className="truncate text-lg font-extrabold text-text">{request.name}</h2>
              <p className="truncate text-xs text-text-muted">
                {request.product?.name} · requested by {request.leader_name || "a member"}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="rounded-lg p-2 text-text-muted hover:bg-blush hover:text-primary">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={approve}>
          <div className="max-h-[70vh] space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
            <dl className="grid grid-cols-2 gap-3 rounded-2xl border border-line bg-white p-4 text-sm">
              <div>
                <dt className="text-xs font-semibold text-text-muted">Regular price</dt>
                <dd className="font-extrabold text-text">{naira(regular)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-text-muted">Target quantity</dt>
                <dd className="font-extrabold text-text">
                  {request.target_quantity} (the leader is one of them)
                </dd>
              </div>
              {request.description && (
                <div className="col-span-2">
                  <dt className="text-xs font-semibold text-text-muted">Description</dt>
                  <dd className="text-text">{request.description}</dd>
                </div>
              )}
            </dl>

            {declining ? (
              <div>
                <label className="mb-2 block text-sm font-semibold text-text">Reason for declining *</label>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="The leader will see this."
                  className={`${inputClass} resize-none`}
                />
              </div>
            ) : (
              <>
                <div>
                  <label className="mb-2 block text-sm font-semibold text-text">Approved group price per unit (₦) *</label>
                  <input type="number" required min="0.01" step="0.01" value={form.group_price} onChange={set("group_price")} className={inputClass} />
                  {form.group_price !== "" && !priceOk && (
                    <p className="mt-1 text-xs font-semibold text-primary-dark">Must be below the regular price.</p>
                  )}
                  {priceOk && (
                    <p className="mt-1 text-xs text-text-muted">
                      Group value {naira(price * request.target_quantity)} · members save {naira(regular - price)} a unit.
                    </p>
                  )}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-text">Replacement period (days) *</label>
                    <input type="number" required min="0" max="365" step="1" value={form.replacement_period_days} onChange={set("replacement_period_days")} className={inputClass} />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-text">Withdrawal penalty (₦)</label>
                    <input type="number" min="0" step="0.01" value={form.penalty_amount} onChange={set("penalty_amount")} className={inputClass} />
                  </div>
                </div>
                <div>
                  <label className="mb-2 block text-sm font-semibold text-text">Payment deadline</label>
                  <input type="date" value={form.payment_deadline} onChange={set("payment_deadline")} className={inputClass} />
                  <p className="mt-1 text-xs text-text-muted">Chosen by the leader. Change it if it no longer works.</p>
                </div>
              </>
            )}
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-line px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            {declining ? (
              <>
                <button type="button" disabled={busy} onClick={() => setDeclining(false)} className="rounded-xl border border-line px-5 py-3 text-sm font-semibold text-text hover:bg-white">
                  Go back
                </button>
                <button
                  type="button"
                  disabled={busy || reason.trim().length < 3}
                  onClick={() => run(() => groupLeaderService.rejectRequest(request.id, reason.trim()), "Request declined.")}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-6 py-3 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {busy && <Loader2 size={17} className="animate-spin" />}
                  Decline request
                </button>
              </>
            ) : (
              <>
                <button type="button" disabled={busy} onClick={() => setDeclining(true)} className="rounded-xl border border-primary-dark px-5 py-3 text-sm font-semibold text-primary-dark">
                  Decline
                </button>
                <button type="submit" disabled={busy || !priceOk} className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-6 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60">
                  {busy && <Loader2 size={17} className="animate-spin" />}
                  Approve and open group
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

// Groups that leaders have asked for. A group opens to members only after
// Admin sets its price here and approves it.
export default function GroupRequests({ onDecided }) {
  const { showToast } = useToast();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    try {
      setRequests((await groupLeaderService.getRequests()).data || []);
    } catch (error) {
      showToast(error.response?.data?.message || "Unable to load group requests.", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <section className="space-y-4 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6">
      <div>
        <h2 className="text-lg font-extrabold text-text">
          Group Requests
          {requests.length > 0 && (
            <span className="ml-2 rounded-full bg-primary-dark px-2.5 py-0.5 text-xs font-bold text-white">{requests.length}</span>
          )}
        </h2>
        <p className="mt-1 text-sm text-text-muted">
          Leaders choose a product and a target. You set each group&apos;s price, then approve or decline.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-text-muted">Loading requests...</p>
      ) : requests.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-white p-4 text-center text-sm text-text-muted">
          No requests are waiting.
        </p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {requests.map((request) => (
            <div key={request.id} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4">
              <Thumb product={request.product} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-text">{request.name}</p>
                <p className="truncate text-xs text-text-muted">
                  {request.product?.name} · {naira(request.regular_price)} · {request.target_quantity} units
                </p>
                <p className="truncate text-xs text-text-muted">
                  {request.leader_name || "Unknown leader"} · {dateText(request.created_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(request)}
                className="shrink-0 rounded-xl bg-primary-dark px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90"
              >
                Review
              </button>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <DecisionModal
          key={selected.id}
          request={selected}
          onClose={() => setSelected(null)}
          onDecided={() => {
            load();
            onDecided?.();
          }}
        />
      )}
    </section>
  );
}
