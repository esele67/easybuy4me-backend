import { CheckCircle2, Receipt } from "lucide-react";

import Modal from "../ui/Modal";
import { money } from "../../utils/memberFormat";
import { primaryButtonClass } from "./controls";

// Only rendered after the backend has verified the payment with Paystack AND
// the receipt exists. Never shown for a pending payment.
export default function PaymentSuccessModal({ data, onClose, onViewReceipt }) {
  if (!data) return null;

  const { contribution, coversEverything } = data;
  const group = contribution.groupMember?.group;
  const item = group?.product?.name || group?.name || "your purchase";

  return (
    <Modal isOpen onClose={onClose} size="sm">
      <div className="pb-2 text-center">
        <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-green-200/70 [animation-iteration-count:2]" />
          <span className="relative flex h-20 w-20 items-center justify-center rounded-full bg-green-600 text-white">
            <CheckCircle2 size={42} />
          </span>
        </div>

        <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-text">
          {coversEverything ? "You're all paid up!" : "Payment successful"}
        </h2>

        <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-text-muted">
          Congratulations! Paystack confirmed your payment of{" "}
          <span className="font-extrabold text-text">
            {money(contribution.amount)}
          </span>{" "}
          for {item}.
          {coversEverything &&
            " You have now covered everything you owe for this purchase."}
        </p>

        {contribution.receipt_number && (
          <p className="mx-auto mt-4 inline-block rounded-full bg-blush px-4 py-1.5 text-xs font-bold text-primary-dark">
            Receipt {contribution.receipt_number}
          </p>
        )}

        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={onViewReceipt}
            className={`w-full ${primaryButtonClass}`}
          >
            <Receipt size={17} />
            View receipt
          </button>

          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-xl text-sm font-semibold text-text-muted transition hover:text-primary"
          >
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
}