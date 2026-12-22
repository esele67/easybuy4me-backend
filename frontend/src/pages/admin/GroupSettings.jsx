import { useState } from "react";

import groupLeaderService from "../../services/groupLeaderService";
import { useToast } from "../../context/ToastContext";
import useLoad from "../../components/group-leader/useLoad";

const input = "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm text-text";
const card = "space-y-4 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6";
const button = "rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white disabled:opacity-50";

const LIMITS = [
  ["min_target_quantity", "Smallest group (units)"],
  ["max_target_quantity", "Largest group (units)"],
  ["max_units_per_member", "Most units per member"],
  ["min_replacement_days", "Shortest replacement period (days)"],
  ["max_replacement_days", "Longest replacement period (days)"],
];
const MODES = ["flexible", "scheduled", "suggested"];

function useSave(showToast) {
  return async (run, done) => {
    try {
      await run();
      showToast(done, "success");
    } catch (error) {
      showToast(error.response?.data?.message || "Unable to save.", "error");
    }
  };
}

function RulesForm({ rules }) {
  const { showToast } = useToast();
  const save = useSave(showToast);
  const [form, setForm] = useState({
    ...rules,
    penalty_options: rules.penalty_options.join(", "),
  });

  const submit = (event) => {
    event.preventDefault();
    const limits = Object.fromEntries(
      LIMITS.map(([key]) => [key, form[key] === null || form[key] === "" ? null : Number(form[key])])
    );
    save(
      () =>
        groupLeaderService.saveRules({
          ...limits,
          contribution_modes: form.contribution_modes,
          penalty_options: form.penalty_options.split(",").filter((v) => v.trim() !== "").map(Number),
          require_group_price: form.require_group_price,
          leader_can_approve_group: form.leader_can_approve_group,
        }),
      "Rules saved."
    );
  };

  const toggleMode = (mode) =>
    setForm((f) => ({
      ...f,
      contribution_modes: f.contribution_modes.includes(mode)
        ? f.contribution_modes.filter((m) => m !== mode)
        : [...f.contribution_modes, mode],
    }));

  return (
    <form onSubmit={submit} className={card}>
      <h2 className="text-xl font-extrabold text-text">Rules for new groups</h2>
      <p className="text-sm text-text-muted">Leave a limit empty for no limit.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {LIMITS.map(([key, label]) => (
          <label key={key} className="text-sm font-semibold text-text">
            {label}
            <input type="number" min="0" value={form[key] ?? ""} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} className={input} />
          </label>
        ))}
        <label className="text-sm font-semibold text-text">
          Penalty amounts leaders may choose (₦, comma separated)
          <input value={form.penalty_options} onChange={(e) => setForm((f) => ({ ...f, penalty_options: e.target.value }))} className={input} />
        </label>
      </div>
      <fieldset className="flex flex-wrap gap-4 text-sm text-text">
        <legend className="mb-2 font-semibold">Payment arrangements allowed</legend>
        {MODES.map((mode) => (
          <label key={mode} className="flex items-center gap-2 capitalize">
            <input type="checkbox" checked={form.contribution_modes.includes(mode)} onChange={() => toggleMode(mode)} />
            {mode}
          </label>
        ))}
      </fieldset>
      {[
        ["require_group_price", "Only allow groups for products with an admin group price"],
        ["leader_can_approve_group", "Let leaders approve their own group's review"],
      ].map(([key, label]) => (
        <label key={key} className="flex items-center gap-2 text-sm text-text">
          <input type="checkbox" checked={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.checked }))} />
          {label}
        </label>
      ))}
      <button type="submit" className={button}>Save rules</button>
    </form>
  );
}

function PriceRow({ product }) {
  const { showToast } = useToast();
  const save = useSave(showToast);
  const [price, setPrice] = useState(product.group_price ?? "");

  const submit = (event) => {
    event.preventDefault();
    save(() => groupLeaderService.setGroupPrice(product.id, Number(price)), `${product.name}: price saved.`);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="font-bold text-text">{product.name}</p>
        <p className="text-xs text-text-muted">Regular price ₦{Number(product.regular_price).toLocaleString("en-NG")}</p>
      </div>
      <input type="number" required min="1" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Group price" aria-label={`Group price for ${product.name}`} className={`${input} sm:!w-48`} />
      <button type="submit" className={button}>Save</button>
    </form>
  );
}

export default function GroupSettings() {
  const rules = useLoad(() => groupLeaderService.getRules());
  const products = useLoad(() => groupLeaderService.getProducts());

  if (rules.loading || products.loading) return <p className="text-sm text-text-muted">Loading...</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-text sm:text-3xl">Group settings</h1>
      {(rules.error || products.error) && <p className="text-sm text-danger">{rules.error || products.error}</p>}
      {rules.data && <RulesForm rules={rules.data} />}
      <section className={card}>
        <h2 className="text-xl font-extrabold text-text">Group prices</h2>
        {(products.data || []).map((product) => (
          <PriceRow key={product.id} product={product} />
        ))}
      </section>
    </div>
  );
}
