import { useCallback, useEffect, useState } from "react";
import { Download, FileText, Loader2 } from "lucide-react";

import Modal from "../ui/Modal";
import memberService from "../../services/memberService";
import { useToast } from "../../context/ToastContext";
import { money } from "../../utils/memberFormat";
import {
  receiptRows,
  renderReceiptPng,
  saveBlob,
} from "../../utils/receiptImage";
import { primaryButtonClass } from "./controls";

export function ReceiptCard({ receipt }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white">
      <div className="bg-primary-dark px-5 py-4 text-white">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-extrabold leading-tight">EasyBuy4Me</p>
            <p className="text-xs text-white/70">Payment receipt</p>
          </div>
          <p className="break-all text-right text-xs font-bold text-white/85">
            {receipt.receipt_number}
          </p>
        </div>
      </div>

      <div className="px-5 py-5">
        <span className="inline-flex items-center rounded-full bg-green-50 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-green-700">
          Payment successful
        </span>

        <p className="mt-4 text-[11px] font-bold uppercase tracking-wide text-text-muted">
          Amount paid
        </p>
        <p className="mt-0.5 break-words text-3xl font-extrabold text-primary-dark">
          {money(receipt.amount)}
        </p>

        <dl className="mt-5 divide-y divide-line/70">
          {receiptRows(receipt).map(([label, value]) => (
            <div
              key={label}
              className="flex items-start justify-between gap-4 py-2.5"
            >
              <dt className="shrink-0 text-xs font-semibold text-text-muted">
                {label}
              </dt>
              <dd className="min-w-0 break-words text-right text-sm font-bold text-text">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <p className="border-t border-line bg-cream px-5 py-3 text-[11px] leading-relaxed text-text-muted">
        Generated from a payment verified directly with Paystack. Keep this as
        proof of payment.
      </p>
    </div>
  );
}

export function ReceiptModal({ contributionId, onClose }) {
  const { showToast } = useToast();
  const [receipt, setReceipt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await memberService.getReceipt(contributionId);
      setReceipt(response?.data?.receipt || null);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          "Unable to load this receipt. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [contributionId]);

  useEffect(() => {
    load();
  }, [load]);

  const downloadPdf = async () => {
    setBusy("pdf");

    try {
      const blob = await memberService.downloadReceiptPdf(contributionId);
      saveBlob(blob, `${receipt.receipt_number}.pdf`);
    } catch {
      showToast("Unable to download the PDF. Please try again.", "error");
    } finally {
      setBusy("");
    }
  };

  const downloadImage = async () => {
    setBusy("image");

    try {
      const blob = await renderReceiptPng(receipt, money);
      saveBlob(blob, `${receipt.receipt_number}.png`);
    } catch {
      showToast("Unable to save the image. Please try again.", "error");
    } finally {
      setBusy("");
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Payment receipt"
      description="Your proof of payment."
      size="md"
    >
      {loading && (
        <div className="flex items-center justify-center gap-2 py-12 text-sm font-semibold text-text-muted">
          <Loader2 size={18} className="animate-spin" />
          Loading receipt...
        </div>
      )}

      {!loading && error && (
        <div className="space-y-3 py-6 text-center">
          <p className="text-sm font-semibold text-red-700">{error}</p>
          <button
            type="button"
            onClick={load}
            className="h-11 rounded-xl border border-line px-5 text-sm font-semibold text-text"
          >
            Try again
          </button>
        </div>
      )}

      {!loading && receipt && (
        <div className="space-y-4">
          <ReceiptCard receipt={receipt} />

          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={downloadPdf}
              disabled={Boolean(busy)}
              className={primaryButtonClass}
            >
              {busy === "pdf" ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <FileText size={17} />
              )}
              Download PDF
            </button>

            <button
              type="button"
              onClick={downloadImage}
              disabled={Boolean(busy)}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-line bg-white px-5 text-sm font-bold text-text transition active:bg-blush disabled:opacity-60"
            >
              {busy === "image" ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <Download size={17} />
              )}
              Save as image
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}