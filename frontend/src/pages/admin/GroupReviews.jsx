import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import reviewService from "../../services/reviewService";
import ExtensionsAndPickup from "../../components/groups/ExtensionsAndPickup";
import { useToast } from "../../context/ToastContext";

const money = (value) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(Number(value || 0));

const input = "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm";
const card = "space-y-3 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6";

function RefundRow({ refund, onDone }) {
  const { showToast } = useToast();
  const [method, setMethod] = useState("bank_transfer");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await reviewService.confirmRefund(refund.id, {
        method,
        reference: reference.trim() || null,
      });
      showToast(response.message, "success");
      await onDone();
    } catch (error) {
      showToast(error.response?.data?.message || "Unable to confirm the refund.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-line bg-white p-4">
      <div className="flex justify-between gap-3">
        <div>
          <p className="font-bold text-text">{refund.groupMember?.full_name}</p>
          <p className="text-xs text-text-muted">
            {refund.groupMember?.group?.name} · {refund.groupMember?.phone || "No phone"}
          </p>
        </div>
        <p className="font-extrabold text-primary-dark">{money(refund.amount)}</p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <select value={method} onChange={(e) => setMethod(e.target.value)} className={input}
          aria-label="Refund method">
          <option value="bank_transfer">Bank transfer</option>
          <option value="cash">Cash</option>
          <option value="pos">POS</option>
          <option value="other">Other</option>
        </select>
        <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={80}
          placeholder="Reference (required for transfer or POS)" className={input} />
        <button type="submit" disabled={busy}
          className="shrink-0 rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">
          Mark as paid
        </button>
      </div>
    </form>
  );
}

export default function GroupReviews() {
  const { showToast } = useToast();
  const [groups, setGroups] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [reviews, pending] = await Promise.all([
        reviewService.getPendingReviews(),
        reviewService.getPendingRefunds(),
      ]);
      setGroups(reviews.data?.groups || []);
      setRefunds(pending.data?.refunds || []);
    } catch (error) {
      showToast(error.response?.data?.message || "Unable to load reviews.", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <p className="text-sm text-text-muted">Loading...</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-text sm:text-3xl">Reviews and refunds</h1>

      <section className={card}>
        <h2 className="text-xl font-extrabold text-text">Groups waiting for review</h2>
        {groups.length === 0 && <p className="text-sm text-text-muted">Nothing to review.</p>}
        {groups.map((group) => (
          <Link key={group.id} to={`/admin/groups/${group.id}`}
            className="flex justify-between rounded-2xl border border-line bg-white p-4 font-bold text-text hover:border-primary-dark">
            <span>{group.name}</span>
            <span className="text-primary-dark">Review</span>
          </Link>
        ))}
      </section>

      <ExtensionsAndPickup />
    </div>
  );
}
