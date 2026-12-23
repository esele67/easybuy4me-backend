import { useState } from "react";
import { CheckCircle2, Clock, Loader2, MapPin, Phone, Wallet } from "lucide-react";

import memberService from "../../services/memberService";
import { useToast } from "../../context/ToastContext";
import { formatDate, money } from "../../utils/memberFormat";
import { primaryButtonClass } from "./controls";

const SUPPORT_PHONE = "+234 903 151 4346";

// What a delivery's status is called on screen, everywhere.
export function deliveryLabel(delivery) {
  const { status = "pending", fee_status: fee, method } = delivery || {};

  if (status === "pending") {
    if (fee === "paid") return "Awaiting confirmation";
    return method === "pickup" && fee !== "unpaid" ? "Preparing" : "Awaiting payment";
  }

  return (
    {
      ready: "Ready for pickup",
      out_for_delivery: "Out for delivery",
      issue_reported: "Issue reported",
      completed: "Completed",
      cancelled: "Cancelled",
    }[status] || status
  );
}

// The delivery fee for one of the member's own orders: what is owed, where the
// payment stands and, once Admin confirms it, what happens next. `item` is a
// delivery from GET /deliveries/me.
export default function DeliveryFeePanel({ item, onChanged }) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState("");

  if (!(Number(item.delivery_fee) > 0)) return null;

  const paid = item.fee_status === "paid";
  const confirmed = paid && Boolean(item.fee_confirmed_at);
  const pickup = item.method === "pickup";
  const attempt = item.latest_payment;

  const fail = (error, fallback) =>
    showToast(error.response?.data?.message || fallback, "error");

  const pay = async () => {
    setBusy("pay");

    try {
      const response = await memberService.payDeliveryFee(item.id);
      // Stay busy: the browser is leaving for Paystack.
      window.location.assign(response.data.authorization_url);
    } catch (error) {
      fail(error, "Unable to start the payment.");
      setBusy("");
      await onChanged?.();
    }
  };

  const check = async () => {
    setBusy("check");

    try {
      const response = await memberService.getDeliveryFeeStatus(attempt.reference);
      if (response.data.status === "success") {
        showToast("Payment received.", "success");
      } else {
        showToast("Paystack has not confirmed this payment yet.", "error");
      }
      await onChanged?.();
    } catch (error) {
      fail(error, "Unable to check the payment.");
    } finally {
      setBusy("");
    }
  };

  const [label, tone] = confirmed
    ? ["Confirmed", "bg-green-100 text-green-700"]
    : paid
      ? ["Paid", "bg-green-100 text-green-700"]
      : ["Not paid", "bg-amber-100 text-amber-800"];

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-white">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div>
          <p className="text-xs font-semibold text-text-muted">Delivery fee</p>
          <p className="text-xl font-extrabold text-text">{money(item.delivery_fee)}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${tone}`}>
          {label}
        </span>
      </div>

      {item.can_pay && (
        <div className="space-y-2 border-t border-dashed border-line px-4 py-3">
          <p className="text-xs text-text-muted">
            Your order is being processed. Pay this fee to move it forward.
          </p>
          <button
            type="button"
            onClick={pay}
            disabled={Boolean(busy)}
            className={`w-full ${primaryButtonClass}`}
          >
            {busy === "pay" ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Wallet size={17} />
            )}
            Pay Delivery Fee
          </button>

          {attempt?.status === "pending" && (
            <button
              type="button"
              onClick={check}
              disabled={Boolean(busy)}
              className="h-10 w-full text-sm font-semibold text-primary-dark underline disabled:opacity-50"
            >
              {busy === "check" ? "Checking..." : "Already paid? Check payment status"}
            </button>
          )}
        </div>
      )}

      {!paid && attempt?.status === "unapplied" && (
        <p className="bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          We received a payment that could not be applied to this order. Please
          contact us on {SUPPORT_PHONE} before paying again.
        </p>
      )}

      {paid && (
        <div className="border-t border-dashed border-line px-4 py-3 text-xs text-text-muted">
          <p className="break-all">
            Reference {item.fee_reference}
            {item.fee_paid_at && ` · ${formatDate(item.fee_paid_at, "—")}`}
          </p>
          {!confirmed && (
            <p className="mt-2 flex gap-2 font-semibold text-text">
              <Clock size={15} className="shrink-0 text-amber-600" />
              Payment received. We will send your{" "}
              {pickup ? "collection" : "delivery"} instructions once it is confirmed.
            </p>
          )}
        </div>
      )}

      {item.instructions && (
        <div className="space-y-3 bg-green-50 px-4 py-3">
          <p className="flex gap-2 text-sm font-semibold leading-relaxed text-green-900">
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
            {/* The address is shown on its own line below. */}
            {item.instructions.split(" Pickup address:")[0]}
          </p>

          {pickup ? (
            <p className="flex gap-2 rounded-xl bg-white p-3 text-sm font-extrabold text-text">
              <MapPin size={18} className="shrink-0 text-primary-dark" />
              <span className="min-w-0 break-words">{item.pickup_address}</span>
            </p>
          ) : (
            <a
              href={`tel:${SUPPORT_PHONE.replace(/\s/g, "")}`}
              className="flex h-11 items-center justify-center gap-2 rounded-xl bg-white text-sm font-extrabold text-primary-dark"
            >
              <Phone size={16} />
              Call {SUPPORT_PHONE}
            </a>
          )}
        </div>
      )}
    </section>
  );
}
