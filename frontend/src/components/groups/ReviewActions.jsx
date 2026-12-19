import { useState } from "react";

import reviewService from "../../services/reviewService";
import { useToast } from "../../context/ToastContext";

const primary =
  "rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white disabled:opacity-50";
const secondary =
  "rounded-xl border border-primary-dark px-5 py-3 text-sm font-semibold text-primary-dark disabled:opacity-50";
const input = "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm";

export default function ReviewActions({ groupId, actions, history, onDone }) {
  const { showToast } = useToast();
  const [note, setNote] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmRemoval, setConfirmRemoval] = useState(false);

  const run = async (call) => {
    setBusy(true);
    try {
      const response = await call();
      showToast(response.message, "success");
      await onDone();
    } catch (error) {
      showToast(error.response?.data?.message || "Something went wrong.", "error");
    } finally {
      setBusy(false);
    }
  };

  if (!Object.values(actions).some(Boolean) && !history?.length) return null;

  return (
    <section className="space-y-4 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6">
      <h2 className="text-xl font-extrabold text-text">Review and management</h2>

      {actions.can_review && (
        <div className="space-y-3">
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Review note (required when rejecting)"
            className={input}
          />
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={busy} className={primary}
              onClick={() => run(() => reviewService.reviewGroup(groupId, "approve", note))}>
              Approve group
            </button>
            <button type="button" disabled={busy || note.trim().length < 5} className={secondary}
              onClick={() => run(() => reviewService.reviewGroup(groupId, "reject", note))}>
              Reject for correction
            </button>
          </div>
        </div>
      )}

      {actions.can_resubmit && (
        <button type="button" disabled={busy} className={primary}
          onClick={() => run(() => reviewService.resubmitGroup(groupId))}>
          Resubmit for review
        </button>
      )}

      {actions.can_set_deadline && (
        <div className="flex flex-col gap-3 sm:flex-row">
          <input type="date" aria-label="New payment deadline" value={date}
            onChange={(event) => setDate(event.target.value)} className={input} />
          <button type="button" disabled={busy || !date} className={secondary}
            onClick={() => run(() => reviewService.setPaymentDeadline(groupId, date))}>
            Set payment deadline
          </button>
        </div>
      )}

      {actions.can_enforce_deadline && (
        <div className="space-y-2">
          {confirmRemoval && (
            <p className="text-sm font-semibold text-primary-dark">
              Members who have not paid in full will be removed. This cannot be undone here.
            </p>
          )}
          <button type="button" disabled={busy} className={secondary}
            onClick={() =>
              confirmRemoval
                ? run(() => reviewService.enforceDeadline(groupId))
                : setConfirmRemoval(true)
            }>
            {confirmRemoval ? "Confirm removal" : "Remove unpaid members"}
          </button>
        </div>
      )}

      {history?.length > 0 && (
        <ul className="space-y-2">
          {history.map((item) => (
            <li key={item.id} className="rounded-xl border border-line bg-white p-3 text-sm">
              <p className="font-bold capitalize text-text">{item.status}</p>
              <p className="text-text-muted">
                {item.reviewed_at
                  ? `${new Date(item.reviewed_at).toLocaleString("en-NG")}${item.reviewer ? ` by ${item.reviewer}` : ""}`
                  : "Waiting for review"}
              </p>
              {item.note && <p className="text-text">{item.note}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}