import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import groupLeaderService from "../../services/groupLeaderService";
import { useToast } from "../../context/ToastContext";
import useLoad from "../../components/group-leader/useLoad";
import Skeleton from "../../components/ui/Skeleton";
import { Card, ErrorBanner, PageHeading } from "../../components/member/ui";
import { primaryButtonClass } from "../../components/member/controls";
import { money, titleCase } from "../../utils/memberFormat";

const input = "mt-1 w-full rounded-xl border border-line bg-white px-4 py-3 text-sm text-text";
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

function Field({ label, hint, children }) {
  return (
    <label className="block text-sm font-bold text-text">
      {label}
      {children}
      {hint && <span className="mt-1 block text-xs font-normal text-text-muted">{hint}</span>}
    </label>
  );
}

function CreateForm({ product, rules }) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    bulk_price: "",
    target_quantity: rules.min_target_quantity || "",
    max_units_per_member: 1,
    contribution_mode: rules.contribution_modes[0],
    installment_amount: "",
    installment_frequency: "monthly",
    schedule_start_date: "",
    payment_deadline: "",
    withdrawals_allowed: true,
    withdrawal_cutoff_date: "",
    replacement_period_days: rules.min_replacement_days ?? 7,
    penalty_amount: 0,
    expected_delivery_date: "",
    terms_text: "",
  });

  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));
  const scheduled = form.contribution_mode === "scheduled";
  const price = product.group_price ?? form.bulk_price;
  const blocked = !product.group_price && rules.require_group_price;
  const penalties = [...new Set([0, ...rules.penalty_options])];

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await groupLeaderService.createGroup({
        ...form,
        product_id: product.id,
        bulk_price: product.group_price ? undefined : Number(form.bulk_price),
        penalty_amount: Number(form.penalty_amount),
        installment_amount: scheduled ? Number(form.installment_amount) : null,
        installment_frequency: scheduled ? form.installment_frequency : null,
        schedule_start_date: scheduled ? form.schedule_start_date : null,
        withdrawal_cutoff_date: (form.withdrawals_allowed && form.withdrawal_cutoff_date) || null,
        expected_delivery_date: form.expected_delivery_date || null,
      });
      showToast("Group created.", "success");
      navigate(`/group-leader/groups/${response.data.group.id}`);
    } catch (error) {
      showToast(error.response?.data?.message || "Unable to create the group.", "error");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Card className="space-y-4 p-4">
        <Field label="Group name">
          <input required minLength={2} maxLength={190} value={form.name} onChange={set("name")} className={input} />
        </Field>
        <Field label="Description (optional)">
          <textarea rows={2} value={form.description} onChange={set("description")} className={input} />
        </Field>
        {product.group_price ? (
          <p className="rounded-xl bg-cream p-3 text-sm text-text">
            Group price <strong>{money(product.group_price)}</strong>, set by EasyBuy4Me.
          </p>
        ) : (
          <Field label="Group price per unit" hint={`Must be below ${money(product.regular_price)}.`}>
            <input type="number" required min="1" step="0.01" value={form.bulk_price} onChange={set("bulk_price")} className={input} />
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Group size (units)">
            <input type="number" required min={rules.min_target_quantity || 1} max={rules.max_target_quantity || undefined} value={form.target_quantity} onChange={set("target_quantity")} className={input} />
          </Field>
          <Field label="Most units per member">
            <input type="number" required min="1" max={rules.max_units_per_member || undefined} value={form.max_units_per_member} onChange={set("max_units_per_member")} className={input} />
          </Field>
        </div>
        {price > 0 && form.target_quantity > 0 && (
          <p className="text-sm text-text-muted">Expected group value: {money(Number(price) * Number(form.target_quantity))}</p>
        )}
      </Card>

      <Card className="space-y-4 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="How members pay">
            <select value={form.contribution_mode} onChange={set("contribution_mode")} className={input}>
              {rules.contribution_modes.map((mode) => (
                <option key={mode} value={mode}>{titleCase(mode)}</option>
              ))}
            </select>
          </Field>
          <Field label="Payment deadline">
            <input type="date" required min={today()} value={form.payment_deadline} onChange={set("payment_deadline")} className={input} />
          </Field>
          {scheduled && (
            <>
              <Field label="Instalment amount">
                <input type="number" required min="1" step="0.01" value={form.installment_amount} onChange={set("installment_amount")} className={input} />
              </Field>
              <Field label="How often">
                <select value={form.installment_frequency} onChange={set("installment_frequency")} className={input}>
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Every two weeks</option>
                  <option value="monthly">Monthly</option>
                </select>
              </Field>
              <Field label="First instalment date">
                <input type="date" required max={form.payment_deadline || undefined} value={form.schedule_start_date} onChange={set("schedule_start_date")} className={input} />
              </Field>
            </>
          )}
          <Field label="Expected delivery (optional)">
            <input type="date" value={form.expected_delivery_date} onChange={set("expected_delivery_date")} className={input} />
          </Field>
        </div>
      </Card>

      <Card className="space-y-4 p-4">
        <label className="flex items-center gap-3 text-sm font-bold text-text">
          <input type="checkbox" checked={form.withdrawals_allowed} onChange={(e) => setForm((f) => ({ ...f, withdrawals_allowed: e.target.checked }))} className="h-5 w-5 accent-primary-dark" />
          Members can ask to withdraw
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          {form.withdrawals_allowed && (
            <Field label="Withdrawal cutoff (optional)">
              <input type="date" value={form.withdrawal_cutoff_date} onChange={set("withdrawal_cutoff_date")} className={input} />
            </Field>
          )}
          <Field label="Days to find a replacement">
            <input type="number" required min={rules.min_replacement_days ?? 0} max={rules.max_replacement_days ?? 365} value={form.replacement_period_days} onChange={set("replacement_period_days")} className={input} />
          </Field>
          <Field label="Withdrawal penalty" hint="Applies only after the whole group has paid.">
            <select value={form.penalty_amount} onChange={set("penalty_amount")} className={input}>
              {penalties.map((amount) => (
                <option key={amount} value={amount}>{amount ? money(amount) : "No penalty"}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Your group's own terms (optional)" hint="Members see these before and after joining.">
          <textarea rows={4} maxLength={5000} value={form.terms_text} onChange={set("terms_text")} className={input} />
        </Field>
      </Card>

      {blocked && <ErrorBanner message="An admin has not set a group price for this product yet." />}
      <button type="submit" disabled={busy || blocked} className={`w-full ${primaryButtonClass}`}>
        {busy ? "Creating..." : "Create group"}
      </button>
    </form>
  );
}

export default function CreateGroup() {
  const [params] = useSearchParams();
  const productId = params.get("product");
  const { data, error, loading, reload } = useLoad(async () => {
    const [products, rules] = await Promise.all([
      groupLeaderService.getProducts(),
      groupLeaderService.getRules(),
    ]);
    return { data: { product: products.data.find((p) => String(p.id) === productId), rules: rules.data } };
  }, productId);

  if (loading) return <Skeleton className="h-96 w-full rounded-2xl" />;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeading title="Create a group" subtitle={data?.product?.name} />
      <ErrorBanner message={error} onRetry={reload} />
      {data?.product ? (
        <CreateForm key={data.product.id} product={data.product} rules={data.rules} />
      ) : (
        <Link to="/group-leader/browse" className={primaryButtonClass}>Choose a product</Link>
      )}
    </div>
  );
}
