import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Loader2, RefreshCw, Truck } from "lucide-react";

import memberService from "../../services/memberService";
import { useToast } from "../../context/ToastContext";
import Modal from "../../components/ui/Modal";
import ProductThumb from "../../components/ui/ProductThumb";
import Skeleton from "../../components/ui/Skeleton";
import StepTracker from "../../components/member/StepTracker";
import DeliveryFeePanel from "../../components/member/DeliveryFeePanel";
import {
  Card,
  EmptyState,
  ErrorBanner,
  PageHeading,
  Pill,
} from "../../components/member/ui";
import {
  Chip,
  ChipRow,
  Segmented,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  textareaClass,
} from "../../components/member/controls";
import { formatDate, money, titleCase } from "../../utils/memberFormat";

const TONES = {
  pending: "amber",
  ready: "blue",
  out_for_delivery: "purple",
  completed: "green",
  cancelled: "red",
  paid: "green",
  unpaid: "amber",
};

const EXPLAIN = {
  pending: "Your order has not been prepared yet.",
  ready: "Your order is ready.",
  out_for_delivery: "Your order is on the way.",
  completed: "Your order has been fulfilled.",
  cancelled: "This delivery was cancelled.",
};

const TABS = [
  "all",
  "pending",
  "ready",
  "out_for_delivery",
  "completed",
  "cancelled",
];

const productOf = (item) => ({
  name: item.groupMember.group.product?.name || item.groupMember.group.name,
  image: item.groupMember.group.product?.image_url || "",
});

const feeText = (item) => {
  if (Number(item.delivery_fee) > 0) return money(item.delivery_fee);
  return item.method === "delivery" ? "Not set yet" : "None";
};

// What to tell the member when Paystack sends them back here.
const RETURN_MESSAGES = {
  checking: ["bg-cream text-text", "Checking your payment with Paystack..."],
  success: ["bg-green-50 text-green-800", "Payment received. An admin will confirm it and send your instructions."],
  pending: ["bg-amber-50 text-amber-800", "Paystack has not received this payment yet. You can try again below."],
  failed: ["bg-red-50 text-red-700", "The payment failed. You have not been marked as paid, so you can try again."],
  abandoned: ["bg-amber-50 text-amber-800", "The payment was not completed. You can try again."],
  unapplied: ["bg-red-50 text-red-700", "Your payment arrived but could not be applied. Please contact us on +234 903 151 4346."],
  unknown: ["bg-amber-50 text-amber-800", "We could not check your payment just now. Refresh in a moment before paying again."],
};

function StatusBadge({ status }) {
  return <Pill tone={TONES[status] || "gray"}>{titleCase(status)}</Pill>;
}

function Progress({ item }) {
  if (item.status === "cancelled") {
    return (
      <p className="rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700">
        {EXPLAIN.cancelled}
      </p>
    );
  }

  const steps =
    item.method === "delivery"
      ? ["pending", "ready", "out_for_delivery", "completed"]
      : ["pending", "ready", "completed"];

  return (
    <StepTracker
      steps={steps}
      current={steps.indexOf(item.status)}
      label={`Delivery status: ${titleCase(item.status)}`}
      labelFor={(step) =>
        step === "ready" && item.method === "pickup"
          ? "Ready for pickup"
          : titleCase(step)
      }
    />
  );
}

function Details({ title, rows }) {
  return (
    <section className="rounded-2xl border border-line bg-cream p-4">
      <h3 className="mb-3 font-extrabold text-text">{title}</h3>
      <dl className="grid grid-cols-2 gap-4">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs font-semibold text-text-muted">{label}</dt>
            <dd className="mt-1 break-words text-sm font-bold text-text">
              {value || "Not available"}
            </dd>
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
      showToast(
        error.response?.data?.message || "Unable to save your choice.",
        "error"
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={save}
      className="space-y-3 rounded-2xl border border-line bg-white p-4"
    >
      <h3 className="font-extrabold text-text">
        {item.method_chosen ? "Change" : "Choose"} how you receive it
      </h3>

      <Segmented
        label="Fulfilment method"
        value={method}
        onChange={setMethod}
        options={[
          ["pickup", "Pickup"],
          ["delivery", "Delivery"],
        ]}
      />

      {method === "pickup" ? (
        <p className="text-sm text-text-muted">
          Collect from: {item.order.pickup_location}
        </p>
      ) : (
        <>
          <textarea
            required
            minLength={5}
            maxLength={400}
            rows={3}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="Delivery address"
            aria-label="Delivery address"
            className={textareaClass}
          />
          <input
            required
            type="tel"
            maxLength={20}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="Recipient phone number"
            aria-label="Recipient phone number"
            className={inputClass}
          />
          <p className="text-xs text-text-muted">
            An admin sets the delivery fee. It is paid separately from your
            group payments.
          </p>
        </>
      )}

      <button
        type="submit"
        disabled={busy}
        className={`w-full ${primaryButtonClass}`}
      >
        {busy && <Loader2 size={17} className="animate-spin" />}
        Confirm choice
      </button>
    </form>
  );
}

function DeliverySheet({ item, onClose, onSaved }) {
  const product = productOf(item);
  const home = item.method === "delivery";

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={product.name}
      description={item.order.reference}
      size="lg"
    >
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <ProductThumb product={product} size="h-12 w-12" />
          <StatusBadge status={item.status} />
        </div>

        <p className="rounded-xl bg-blush p-3 text-sm font-semibold text-primary-dark">
          {EXPLAIN[item.status]}
          {item.completed_at &&
            ` Completed on ${formatDate(item.completed_at, "—")}.`}
        </p>

        <Progress item={item} />

        <DeliveryFeePanel item={item} onChanged={onSaved} />

        <Details
          title="Order"
          rows={[
            ["Group", item.groupMember.group.name],
            ["Quantity", item.quantity_expected],
            ["Order date", formatDate(item.order.createdAt, "Not set")],
            ["Order status", titleCase(item.order.status)],
          ]}
        />

        <Details
          title={home ? "Delivery" : "Pickup"}
          rows={
            home
              ? [
                  ["Address", item.delivery_address],
                  ["Recipient", item.groupMember.full_name],
                  ["Phone", item.recipient_phone],
                  [
                    "Expected date",
                    formatDate(item.order.expected_delivery_date, "Not set"),
                  ],
                  ...(item.agent
                    ? [
                        [
                          "Delivery agent",
                          `${item.agent.full_name}${
                            item.agent.phone ? `, ${item.agent.phone}` : ""
                          }`,
                        ],
                      ]
                    : []),
                ]
              : [
                  ["Pickup location", item.pickup_address || item.order.pickup_location],
                  [
                    "Ready to collect",
                    item.status === "ready"
                      ? "Yes"
                      : item.status === "completed"
                        ? "Collected"
                        : "Not yet",
                  ],
                  [
                    "Expected date",
                    formatDate(item.order.expected_delivery_date, "Not set"),
                  ],
                  [
                    "Bring",
                    item.fee_status === "paid"
                      ? "Your order reference and Paystack email receipt"
                      : "Your order reference",
                  ],
                ]
          }
        />

        {item.can_choose && (
          <MethodForm key={item.id} item={item} onSaved={onSaved} />
        )}
      </div>
    </Modal>
  );
}

export default function MyDeliveries() {
  const [data, setData] = useState({ deliveries: [], summary: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("all");
  const [viewingId, setViewingId] = useState(null);
  const [params, setParams] = useSearchParams();
  const [returned, setReturned] = useState("");

  const load = useCallback(async () => {
    setError("");

    try {
      const response = await memberService.getMyDeliveries();
      setData(response.data);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to load your deliveries."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Back from Paystack: ask the backend to verify. Coming back proves nothing.
  const returnReference = params.get("reference") || params.get("trxref");

  useEffect(() => {
    if (!returnReference?.startsWith("EB4M-DF-")) return;

    setParams({}, { replace: true });
    setReturned("checking");

    memberService
      .getDeliveryFeeStatus(returnReference)
      .then(async (response) => {
        setReturned(response.data.status);
        await load();
      })
      .catch(() => setReturned("unknown"));
  }, [returnReference, setParams, load]);

  const closeSheet = useCallback(() => setViewingId(null), []);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-12 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  const { deliveries, summary } = data;
  const shown = deliveries.filter((d) => tab === "all" || d.status === tab);
  const viewing = deliveries.find((d) => d.id === viewingId) || null;

  const stats = [
    ["Total", summary.total],
    ["Pending", summary.pending],
    ["Ready", summary.ready_for_pickup],
    ["On the way", summary.out_for_delivery],
    ["Done", summary.completed],
  ];

  return (
    <div className="mx-auto w-full max-w-4xl">
      <PageHeading
        title="My deliveries"
        subtitle="Track the fulfilment of your orders."
        action={
          <button type="button" onClick={load} className={primaryButtonClass}>
            <RefreshCw size={17} />
            Refresh
          </button>
        }
      />

      <div className="space-y-5">
        <ErrorBanner message={error} onRetry={load} />

        {RETURN_MESSAGES[returned] && (
          <p role="status" className={`rounded-2xl p-4 text-sm font-semibold ${RETURN_MESSAGES[returned][0]}`}>
            {RETURN_MESSAGES[returned][1]}
          </p>
        )}

        <div className="flex items-center gap-3">
          <Card className="min-w-0 flex-1 p-4">
            <dl className="grid grid-cols-5 divide-x divide-line text-center">
              {stats.map(([label, value]) => (
                <div key={label} className="px-0.5">
                  <dd className="text-xl font-extrabold text-text">
                    {value ?? 0}
                  </dd>
                  <dt className="text-[10px] font-semibold text-text-muted">
                    {label}
                  </dt>
                </div>
              ))}
            </dl>
          </Card>
          <button
            type="button"
            onClick={load}
            aria-label="Refresh"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-text-muted shadow-sm transition active:scale-95 lg:hidden"
          >
            <RefreshCw size={17} />
          </button>
        </div>

        <ChipRow label="Filter deliveries">
          {TABS.map((item) => (
            <Chip key={item} active={tab === item} onClick={() => setTab(item)}>
              {titleCase(item)}
            </Chip>
          ))}
        </ChipRow>

        {shown.length === 0 ? (
          <EmptyState
            icon={Truck}
            title="No deliveries here"
            message="Your deliveries appear after you place an order."
            action={{ label: "Go to my orders", to: "/member/orders" }}
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {shown.map((item) => (
              <Card key={item.id} className="space-y-4 p-4">
                <div className="flex items-start gap-3">
                  <ProductThumb product={productOf(item)} size="h-12 w-12" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-extrabold text-text">
                      {productOf(item).name}
                    </p>
                    <p className="truncate text-xs text-text-muted">
                      {item.groupMember.group.name} · {item.order.reference}
                    </p>
                  </div>
                  <StatusBadge status={item.status} />
                </div>

                <Progress item={item} />

                <dl className="grid grid-cols-2 gap-x-3 gap-y-3 rounded-xl bg-cream p-3 text-xs">
                  {[
                    ["Quantity", item.quantity_expected],
                    ["Method", titleCase(item.method)],
                    ["Delivery fee", feeText(item)],
                    [
                      "Expected date",
                      formatDate(item.order.expected_delivery_date, "Not set"),
                    ],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-text-muted">{label}</dt>
                      <dd className="font-extrabold text-text">{value}</dd>
                    </div>
                  ))}
                </dl>

                {item.can_choose && (
                  <p className="rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
                    Choose how you want to receive this order.
                  </p>
                )}

                <DeliveryFeePanel item={item} onChanged={load} />

                <button
                  type="button"
                  onClick={() => setViewingId(item.id)}
                  className={`w-full ${
                    item.can_choose ? primaryButtonClass : secondaryButtonClass
                  }`}
                >
                  {item.can_choose ? "Choose and track" : "Track delivery"}
                </button>
              </Card>
            ))}
          </div>
        )}

        <p className="text-center text-xs text-text-muted">
          Need to see your orders?{" "}
          <Link to="/member/orders" className="font-bold text-primary-dark underline">
            Go to My orders
          </Link>
        </p>
      </div>

      {viewing && (
        <DeliverySheet item={viewing} onClose={closeSheet} onSaved={load} />
      )}
    </div>
  );
}
