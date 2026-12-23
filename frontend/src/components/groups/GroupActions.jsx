import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";

import orderService from "../../services/orderService";
import productService from "../../services/productService";
import reviewService from "../../services/reviewService";
import { useToast } from "../../context/ToastContext";
import { useCelebration } from "../../context/CelebrationContext";

const card = "space-y-3 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6";
const input = "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm";
const button =
  "rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white disabled:opacity-50";

// onSuccess, when given, replaces the success toast.
function useSubmit(onDone, onSuccess) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  const submit = async (event, call) => {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await call();
      if (onSuccess) onSuccess(response);
      else showToast(response.message, "success");
      await onDone();
    } catch (error) {
      showToast(error.response?.data?.message || "Something went wrong.", "error");
    } finally {
      setBusy(false);
    }
  };

  return [busy, submit];
}

function OrderForm({ membershipId, pickupLocation, groupName, ordersPath, onDone }) {
  const { celebrate } = useCelebration();
  const [method, setMethod] = useState("pickup");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  // Runs only after the backend has created the order. The modal is global, so
  // it stays open when this form disappears on refresh.
  const [busy, submit] = useSubmit(onDone, (response) =>
    celebrate("my_order_placed", {
      groupName,
      reference: response?.data?.order?.reference,
      actionTo: ordersPath,
    })
  );

  return (
    <form className={card}
      onSubmit={(e) => submit(e, () => orderService.placeOrder(membershipId, {
        method,
        delivery_address: address || null,
        recipient_phone: phone || null,
      }))}>
      <h2 className="text-xl font-extrabold text-text">Place your order</h2>
      <select value={method} onChange={(e) => setMethod(e.target.value)} className={input}
        aria-label="Fulfilment method">
        <option value="pickup">Pickup</option>
        <option value="delivery">Delivery</option>
      </select>
      {method === "pickup" ? (
        <p className="text-sm text-text-muted">Collect from: {pickupLocation}</p>
      ) : (
        <>
          <textarea required minLength={5} maxLength={400} value={address}
            onChange={(e) => setAddress(e.target.value)} placeholder="Delivery address" className={input} />
          <input required type="tel" maxLength={20} value={phone}
            onChange={(e) => setPhone(e.target.value)} placeholder="Recipient phone number" className={input} />
          <p className="text-xs text-text-muted">The delivery fee is set by the admin and paid separately.</p>
        </>
      )}
      <button type="submit" disabled={busy} className={button}>Place order</button>
    </form>
  );
}

function Extensions({ groupId, canRequest, requests, isAdmin, onDone }) {
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [busy, submit] = useSubmit(onDone);

  return (
    <section className={card}>
      <h2 className="text-xl font-extrabold text-text">Deadline extension</h2>
      {canRequest && (
        <form className="space-y-3"
          onSubmit={(e) => submit(e, () =>
            reviewService.requestExtension(groupId, { requested_date: date, reason }))}>
          <input required type="date" value={date} onChange={(e) => setDate(e.target.value)}
            className={input} aria-label="Requested deadline" />
          <textarea required minLength={5} maxLength={500} value={reason}
            onChange={(e) => setReason(e.target.value)} placeholder="Why do you need more time?"
            className={input} />
          <button type="submit" disabled={busy} className={button}>Request extension</button>
        </form>
      )}
      {requests.map((item) => (
        <div key={item.id} className="space-y-2 rounded-xl border border-line bg-white p-3 text-sm text-text">
          <p>
            <strong className="capitalize">{item.status}</strong>: until {item.requested_date}. {item.reason}
            {item.decision_note && ` Admin note: ${item.decision_note}`}
          </p>
          {isAdmin && item.status === "pending" && (
            <div className="flex gap-3">
              {["approve", "reject"].map((decision) => (
                <button key={decision} type="button" disabled={busy} className={`${button} capitalize`}
                  onClick={(e) => submit(e, () => reviewService.decideExtension(item.id, { decision, note: null }))}>
                  {decision}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

const FIELDS = [
  ["name", "Group name", "text"],
  ["description", "Description", "text"],
  ["regular_price", "Regular price", "number"],
  ["bulk_price", "Bulk price", "number"],
  ["target_quantity", "Target quantity", "number"],
  ["max_units_per_member", "Max units per member", "number"],
  ["replacement_period_days", "Replacement period (days)", "number"],
  ["penalty_amount", "Withdrawal penalty after full payment (₦)", "number"],
  ["payment_deadline", "Payment deadline", "date"],
  ["expected_delivery_date", "Expected delivery", "date"],
];

function EditGroup({ groupId, settings, onDone }) {
  const [form, setForm] = useState(settings);
  const [products, setProducts] = useState([]);
  const [override, setOverride] = useState(false);
  const [busy, submit] = useSubmit(onDone);

  useEffect(() => {
    productService
      .getProducts({ page: 1, limit: 100 })
      .then((response) => setProducts(response?.data?.products || []))
      .catch(() => {});
  }, []);

  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const save = (event) =>
    submit(event, () =>
      reviewService.updateGroup(groupId, {
        ...form,
        payment_deadline: form.payment_deadline || undefined,
        expected_delivery_date: form.expected_delivery_date || null,
        confirm_override: override,
      })
    );

  return (
    <details className={card}>
      <summary className="cursor-pointer text-xl font-extrabold text-text">Edit group</summary>
      <form onSubmit={save} className="grid gap-3 pt-3 sm:grid-cols-2">
        <label className="text-sm font-semibold text-text">
          Product
          <select value={form.product_id} className={input}
            onChange={(e) => set("product_id", Number(e.target.value))}>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
        {FIELDS.map(([key, label, type]) => (
          <label key={key} className="text-sm font-semibold text-text">
            {label}
            <input type={type} step={type === "number" ? "any" : undefined}
              value={form[key] ?? ""} onChange={(e) => set(key, e.target.value)} className={input} />
          </label>
        ))}
        <label className="flex items-center gap-2 text-sm text-text">
          <input type="checkbox" checked={Boolean(form.withdrawals_allowed)}
            onChange={(e) => set("withdrawals_allowed", e.target.checked)} />
          Allow withdrawals
        </label>
        <label className="flex items-center gap-2 text-sm text-primary-dark">
          <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} />
          Override: change price, quantity or product after members joined
        </label>
        <button type="submit" disabled={busy} className={button}>Save changes</button>
      </form>
    </details>
  );
}

export default function GroupActions({ data, onDone }) {
  const { pathname } = useLocation();
  const { group, actions, my_order: order } = data;
  const ordersPath = pathname.startsWith("/group-leader") ? "/group-leader/orders" : "/member/orders";

  return (
    <>
      {actions.can_order && (
        <OrderForm membershipId={data.my_membership_id} pickupLocation={data.pickup_location}
          groupName={group.name} ordersPath={ordersPath} onDone={onDone} />
      )}
      {order && (
        <p className="rounded-2xl bg-blush p-4 text-sm font-semibold text-primary-dark">
          Your order {order.reference} is {order.status}.{" "}
          <Link to={ordersPath} className="underline">View my orders</Link>
        </p>
      )}
      {(actions.can_request_extension || data.extensions?.length > 0) && (
        <Extensions groupId={group.id} canRequest={actions.can_request_extension}
          requests={data.extensions} isAdmin={data.viewer.is_admin} onDone={onDone} />
      )}
      {data.settings && <EditGroup groupId={group.id} settings={data.settings} onDone={onDone} />}
    </>
  );
}
