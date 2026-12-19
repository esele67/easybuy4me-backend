import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  AlertCircle, Check, CheckCircle2, Clock, Package, PackageCheck, RefreshCw, Truck, X,
} from "lucide-react";

import memberService from "../../services/memberService";
import { useToast } from "../../context/ToastContext";
import ProductThumb from "../../components/ui/ProductThumb";
import Skeleton, { StatCardSkeleton } from "../../components/ui/Skeleton";

const STYLES = `
  @keyframes md-rise {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .md-rise { animation: md-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both; animation-delay: var(--d, 0ms); }
  @media (prefers-reduced-motion: reduce) { .md-rise { animation: none; } }
`;

const BADGES = {
  pending: "bg-amber-100 text-amber-700",
  ready: "bg-blue-100 text-blue-700",
  out_for_delivery: "bg-purple-100 text-purple-700",
  completed: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
  paid: "bg-green-100 text-green-700",
  unpaid: "bg-amber-100 text-amber-700",
};

const EXPLAIN = {
  pending: "Your order has not been prepared yet.",
  ready: "Your order is ready.",
  out_for_delivery: "Your order is on the way.",
  completed: "Your order has been fulfilled.",
  cancelled: "This delivery was cancelled.",
};

const TABS = ["all", "pending", "ready", "out_for_delivery", "completed", "cancelled"];
const input = "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary";
const primary = "rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50";

const readable = (value) => String(value || "").replaceAll("_", " ");
const money = (value) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(Number(value || 0));
const day = (value) =>
  value ? new Date(value).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }) : "Not set";

const productOf = (item) => ({
  name: item.groupMember.group.product?.name || item.groupMember.group.name,
  image: item.groupMember.group.product?.image_url || "",
});

const feeText = (item) => {
  if (item.method !== "delivery") return "None";
  return Number(item.delivery_fee) > 0 ? money(item.delivery_fee) : "Not set yet";
};

function Badge({ status }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold capitalize ${BADGES[status] || "bg-gray-100 text-gray-600"}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {readable(status)}
    </span>
  );
}

function StatCard({ label, value, description, icon: Icon, index }) {
  return (
    <div className="md-rise group relative overflow-hidden rounded-2xl border border-primary-dark/15 bg-cream p-5 shadow-md transition duration-200 hover:-translate-y-0.5 hover:border-primary-dark hover:bg-primary-dark" style={{ "--d": `${index * 70}ms` }}>
      <Icon aria-hidden="true" className="pointer-events-none absolute -bottom-5 -right-3 h-24 w-24 text-primary opacity-[0.07] group-hover:text-white group-hover:opacity-10" />
      <div className="relative flex items-start justify-between gap-3">
        <h3 className="font-bold text-text group-hover:text-white">{label}</h3>
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary-dark text-white group-hover:bg-white group-hover:text-primary-dark">
          <Icon size={20} />
        </span>
      </div>
      <p className="relative mt-3 text-3xl font-extrabold text-text group-hover:text-white">{value}</p>
      <p className="relative mt-1 text-sm text-text-muted group-hover:text-white/75">{description}</p>
    </div>
  );
}

function Progress({ item }) {
  if (item.status === "cancelled") {
    return <p className="rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700">{EXPLAIN.cancelled}</p>;
  }

  const steps = item.method === "delivery"
    ? ["pending", "ready", "out_for_delivery", "completed"]
    : ["pending", "ready", "completed"];
  const current = steps.indexOf(item.status);

  return (
    <ol className="flex" aria-label={`Delivery status: ${readable(item.status)}`}>
      {steps.map((step, index) => {
        const reached = index <= current;
        return (
          <li key={step} className="relative flex-1 text-center">
            {index > 0 && <span className={`absolute right-1/2 top-3 h-0.5 w-full ${reached ? "bg-primary-dark" : "bg-line"}`} />}
            <span className={`relative mx-auto flex h-6 w-6 items-center justify-center rounded-full border-2 ${reached ? "border-primary-dark bg-primary-dark text-white" : "border-line bg-white"}`}>
              {reached && <Check size={13} strokeWidth={3} />}
            </span>
            <span className={`mt-1.5 block text-[10px] font-semibold capitalize sm:text-xs ${reached ? "text-primary-dark" : "text-text-muted"}`}>
              {step === "ready" && item.method === "pickup" ? "Ready for pickup" : readable(step)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Details({ title, rows }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-4">
      <h3 className="mb-3 font-extrabold text-text">{title}</h3>
      <dl className="grid grid-cols-2 gap-4">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs font-semibold text-text-muted">{label}</dt>
            <dd className="mt-1 break-words text-sm font-bold text-text">{value || "Not available"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function MethodForm({ item, onSaved }) {
  const { showToast } = useToast();
  const [method, setMethod] = useState(item.method);
  const [address, setAddress] = useState(item.delivery_address || "");
  const [phone, setPhone] = useState(item.recipient_phone || "");
  const [busy, setBusy] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await memberService.chooseDeliveryMethod(item.id, {
        method,
        delivery_address: method === "delivery" ? address : null,
        recipient_phone: method === "delivery" ? phone : null,
      });
      showToast(response.message, "success");
      await onSaved(response.data.delivery);
    } catch (error) {
      showToast(error.response?.data?.message || "Unable to save your choice.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-3 rounded-2xl border border-line bg-white p-4">
      <h3 className="font-extrabold text-text">{item.method_chosen ? "Change" : "Choose"} fulfilment method</h3>
      <select value={method} onChange={(e) => setMethod(e.target.value)} className={input} aria-label="Fulfilment method">
        <option value="pickup">Pickup</option>
        <option value="delivery">Delivery</option>
      </select>
      {method === "pickup" ? (
        <p className="text-sm text-text-muted">Collect from: {item.order.pickup_location}</p>
      ) : (
        <>
          <textarea required minLength={5} maxLength={400} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Delivery address" className={input} />
          <input required type="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Recipient phone number" className={input} />
          <p className="text-xs text-text-muted">An admin sets the delivery fee. It is paid separately from your group payments.</p>
        </>
      )}
      <button type="submit" disabled={busy} className={primary}>Confirm choice</button>
    </form>
  );
}

function DeliveryModal({ item, onClose, onSaved }) {
  const product = productOf(item);
  const home = item.method === "delivery";

  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Delivery tracking" className="flex max-h-[92vh] w-full max-w-2xl animate-fade-up flex-col overflow-hidden rounded-3xl border border-line bg-cream shadow-2xl">
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <ProductThumb product={product} size="h-12 w-12" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-extrabold text-text">{product.name}</h2>
            <p className="truncate text-xs text-text-muted">{item.order.reference}</p>
          </div>
          <Badge status={item.status} />
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-text-muted hover:bg-blush"><X size={20} /></button>
        </div>

        <div className="space-y-5 overflow-y-auto p-5">
          <p className="rounded-xl bg-blush p-3 text-sm font-semibold text-primary-dark">
            {EXPLAIN[item.status]}
            {item.completed_at && ` Completed on ${day(item.completed_at)}.`}
          </p>
          <Progress item={item} />

          <Details title="Order" rows={[
            ["Group", item.groupMember.group.name],
            ["Quantity", item.quantity_expected],
            ["Order date", day(item.order.createdAt)],
            ["Order status", readable(item.order.status)],
          ]} />

          <Details title={home ? "Delivery" : "Pickup"} rows={home ? [
            ["Address", item.delivery_address],
            ["Recipient", item.groupMember.full_name],
            ["Phone", item.recipient_phone],
            ["Expected date", day(item.order.expected_delivery_date)],
            ...(item.agent ? [["Delivery agent", `${item.agent.full_name}${item.agent.phone ? `, ${item.agent.phone}` : ""}`]] : []),
          ] : [
            ["Pickup location", item.order.pickup_location],
            ["Ready to collect", item.status === "ready" ? "Yes" : item.status === "completed" ? "Collected" : "Not yet"],
            ["Expected date", day(item.order.expected_delivery_date)],
            ["Bring", "Your order reference"],
          ]} />

          {home && (
            <Details title="Delivery fee" rows={[
              ["Amount", feeText(item)],
              ["Status", <Badge key="fee" status={item.fee_status} />],
              ["Reference", item.fee_reference],
              ["Date paid", item.fee_paid_at ? day(item.fee_paid_at) : null],
            ]} />
          )}
          {item.fee_status === "unpaid" && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
              You owe {money(item.delivery_fee)}. Pay EasyBuy4Me and an admin will confirm it. Your delivery waits until then.
            </p>
          )}

          {item.can_choose && <MethodForm key={item.id} item={item} onSaved={onSaved} />}
        </div>
      </div>
    </div>
  );
}

export default function Deliveries() {
  const { pathname } = useLocation();
  const [data, setData] = useState({ deliveries: [], summary: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("all");
  const [viewing, setViewing] = useState(null);
  const ordersPath = pathname.startsWith("/group-leader") ? "/group-leader/orders" : "/member/orders";

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await memberService.getMyDeliveries();
      setData(response.data);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load your deliveries.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const closeModal = useCallback(() => setViewing(null), []);
  const saved = async (delivery) => {
    setViewing(delivery);
    await load();
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => <StatCardSkeleton key={i} />)}
        </div>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const { deliveries, summary } = data;
  const shown = deliveries.filter((d) => tab === "all" || d.status === tab);
  const stats = [
    ["Total Deliveries", summary.total, "All your deliveries", Package],
    ["Pending", summary.pending, "Being prepared", Clock],
    ["Ready for Pickup", summary.ready_for_pickup, "Ready to collect", PackageCheck],
    ["Out for Delivery", summary.out_for_delivery, "On the way", Truck],
    ["Completed", summary.completed, "Fulfilled", CheckCircle2],
  ];

  return (
    <div className="space-y-6 lg:space-y-8">
      <style>{STYLES}</style>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-text sm:text-3xl">My Deliveries</h1>
          <p className="mt-1 text-sm text-text-muted">Track the fulfilment of your orders.</p>
        </div>
        <button type="button" onClick={load} className={`inline-flex items-center justify-center gap-2 ${primary}`}>
          <RefreshCw size={17} /> Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={19} />
          <p className="flex-1">{error}</p>
          <button type="button" onClick={load} className="font-semibold underline">Try again</button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {stats.map(([label, value, description, icon], index) => (
          <StatCard key={label} index={index} label={label} value={value ?? 0} description={description} icon={icon} />
        ))}
      </div>

      <section className="space-y-5 rounded-2xl border border-white/50 bg-cream p-4 shadow-md sm:p-6">
        <div className="flex gap-6 overflow-x-auto border-b border-line">
          {TABS.map((item) => (
            <button key={item} type="button" onClick={() => setTab(item)}
              className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-semibold capitalize ${tab === item ? "border-primary-dark text-primary-dark" : "border-transparent text-text-muted hover:text-primary"}`}>
              {readable(item)}
            </button>
          ))}
        </div>

        {shown.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-white px-5 py-12 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blush text-primary"><Truck size={26} /></span>
            <p className="font-bold text-text">No deliveries here</p>
            <p className="max-w-sm text-sm text-text-muted">Your deliveries appear after you place an order.</p>
            <Link to={ordersPath} className={`mt-3 ${primary}`}>Go to My Orders</Link>
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {shown.map((item, index) => (
              <article key={item.id} className="md-rise flex flex-col gap-4 rounded-2xl border border-line bg-white p-4 shadow-sm hover:border-primary-dark sm:p-5" style={{ "--d": `${Math.min(index, 6) * 70}ms` }}>
                <div className="flex items-start gap-3">
                  <ProductThumb product={productOf(item)} size="h-14 w-14" />
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-lg font-extrabold text-text">{productOf(item).name}</h3>
                    <p className="truncate text-xs text-text-muted">{item.groupMember.group.name} · {item.order.reference}</p>
                  </div>
                  <Badge status={item.status} />
                </div>
                <Progress item={item} />
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  {[
                    ["Quantity", item.quantity_expected],
                    ["Order date", day(item.order.createdAt)],
                    ["Method", readable(item.method)],
                    ["Order status", readable(item.order.status)],
                    ["Delivery fee", feeText(item)],
                    ["Expected date", day(item.order.expected_delivery_date)],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-xs text-text-muted">{label}</dt>
                      <dd className="font-bold capitalize text-text">{value}</dd>
                    </div>
                  ))}
                </dl>
                <button type="button" onClick={() => setViewing(item)} className={`mt-auto ${primary}`}>Track delivery</button>
              </article>
            ))}
          </div>
        )}
      </section>

      {viewing && <DeliveryModal item={viewing} onClose={closeModal} onSaved={saved} />}
    </div>
  );
}