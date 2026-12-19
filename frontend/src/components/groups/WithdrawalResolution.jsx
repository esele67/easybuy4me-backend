import { useCallback, useEffect, useState } from "react";

import resolutionService from "../../services/resolutionService";
import { useToast } from "../../context/ToastContext";

const input = "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm";
const button = "rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white disabled:opacity-50";
const money = (value) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(Number(value || 0));
const readable = (value) => String(value || "").replaceAll("_", " ");

function Figures({ data }) {
  const rows = [
    ["Amount due", data.amount_due],
    ["Confirmed payments", data.confirmed_payments],
    ["Confirmed refunds", data.confirmed_refunds],
    ["Outstanding", data.outstanding],
    ["Penalty", data.penalty],
    ["Eligible refund", data.eligible_refund],
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-text-muted">{label}</dt>
          <dd className="text-sm font-bold text-text">{money(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function WithdrawalResolution({ groupId, onDone }) {
  const { showToast } = useToast();
  const [data, setData] = useState({ candidates: [], resolutions: [] });
  const [text, setText] = useState({});
  const [agreed, setAgreed] = useState({});
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await resolutionService.getForLeader(groupId);
      setData(response.data);
    } catch (error) {
      showToast(error.response?.data?.message || "Unable to load withdrawals.", "error");
    }
  }, [groupId, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (call, refreshPage) => {
    setBusy(true);
    try {
      const response = await call();
      showToast(response.message, "success");
      setConfirming(null);
      await load();
      if (refreshPage) await onDone();
    } catch (error) {
      showToast(error.response?.data?.message || "Something went wrong.", "error");
    } finally {
      setBusy(false);
    }
  };

  if (!data.candidates.length && !data.resolutions.length) return null;

  return (
    <section className="space-y-4 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6">
      <h2 className="text-xl font-extrabold text-text">Resolve member withdrawal</h2>

      {data.candidates.map((item) => {
        const key = `new-${item.withdrawal_request_id}`;
        return (
          <form key={key} className="space-y-3 rounded-2xl border border-line bg-white p-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => resolutionService.submit({
                withdrawal_request_id: item.withdrawal_request_id,
                explanation: text[key],
              }));
            }}>
            <p className="font-bold text-text">
              {item.name} · membership #{item.membership_id} · {item.quantity} unit(s)
            </p>
            <p className="text-sm text-text-muted">
              Reason: {item.reason}. Replacement deadline:{" "}
              {item.deadline ? new Date(item.deadline).toLocaleDateString("en-NG") : "not set"}
            </p>
            <Figures data={item.money} />
            <textarea required minLength={5} maxLength={500} value={text[key] || ""} className={input}
              onChange={(e) => setText({ ...text, [key]: e.target.value })}
              placeholder="Why could a replacement not be found?" />
            <label className="flex gap-2 text-sm text-text">
              <input type="checkbox" required checked={Boolean(agreed[key])}
                onChange={(e) => setAgreed({ ...agreed, [key]: e.target.checked })} />
              No replacement can be found. Reduce the group by {item.quantity} unit(s).
            </label>
            <button type="submit" disabled={busy} className={button}>Send to admin</button>
          </form>
        );
      })}

      {data.resolutions.map((item) => (
        <div key={item.id} className="space-y-3 rounded-2xl border border-line bg-white p-4">
          <p className="font-bold text-text">
            {item.reference} · {item.member.name}
          </p>
          <p className="text-sm capitalize text-primary-dark">{readable(item.status)}</p>
          <Figures data={item.money} />
          {item.decision_note && <p className="text-sm text-text">Admin: {item.decision_note}</p>}

          {item.status === "info_requested" && (
            <form className="space-y-3" onSubmit={(e) => {
              e.preventDefault();
              run(() => resolutionService.reply(item.id, text[item.id]));
            }}>
              <textarea required minLength={5} maxLength={500} value={text[item.id] || ""} className={input}
                onChange={(e) => setText({ ...text, [item.id]: e.target.value })} placeholder="Your reply" />
              <button type="submit" disabled={busy} className={button}>Send reply</button>
            </form>
          )}

          {item.status === "reduction_approved" && (confirming === item.id ? (
            <div className="space-y-3 rounded-xl bg-blush p-3 text-sm text-primary-dark">
              <p>
                {item.member.name} will be removed. The group goes from {item.original_quantity} to{" "}
                {item.original_quantity - item.member_quantity} units, and its value from{" "}
                {money(item.group.current_value)} to {money(item.group.new_value)}. The admin has
                completed the financial settlement.
              </p>
              <button type="button" disabled={busy} className={button}
                onClick={() => run(() => resolutionService.finalize(item.id), true)}>
                Yes, reduce the group
              </button>
              <button type="button" className="ml-3 font-semibold underline" onClick={() => setConfirming(null)}>
                Not now
              </button>
            </div>
          ) : (
            <button type="button" className={button} onClick={() => setConfirming(item.id)}>
              Confirm group quantity reduction
            </button>
          ))}
        </div>
      ))}
    </section>
  );
}