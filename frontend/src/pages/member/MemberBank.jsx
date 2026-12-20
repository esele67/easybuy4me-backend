import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { Landmark, Loader2 } from "lucide-react";

import AccountNav from "../../components/member/AccountNav";
import Modal from "../../components/ui/Modal";
import {
  Card,
  EmptyState,
  ErrorBanner,
  PageHeading,
} from "../../components/member/ui";
import {
  Field,
  inputClass,
  primaryButtonClass,
} from "../../components/member/controls";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import authService from "../../services/authService";
import settlementService from "../../services/settlementService";
import { canManageBank } from "../../utils/account";

const EMPTY_FORM = { bank_name: "", account_name: "", account_number: "" };

export default function MemberBank() {
  const { user, syncUser } = useAuth();
  const { showToast } = useToast();
  const allowed = canManageBank(user);

  const [bank, setBank] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await authService.getMyProfile();

      syncUser(response.data.user);
      setBank(response.data.bank);
      setLoadError("");
    } catch (err) {
      setLoadError(
        err.response?.data?.message ||
          "We couldn't load your bank details. Please try again."
      );
    }
  }, [syncUser]);

  useEffect(() => {
    if (allowed) load();
  }, [allowed, load]);

  // Roles without a refund account have nothing to manage here.
  if (!allowed) return <Navigate to="/account/profile" replace />;

  // Refunds are paid to the details on file at the moment an admin pays them,
  // so changing details while a payout is in progress needs an explicit OK.
  const needsConfirm =
    Boolean(bank?.has_details) && bank?.has_open_payout !== false;

  const startEditing = () => {
    setForm({
      bank_name: bank?.bank_name || "",
      account_name: bank?.account_name || "",
      account_number: "", // never pre-filled: the full number is not sent here
    });
    setConfirmed(false);
    setError("");
    setEditing(true);
  };

  const closeEditing = () => {
    if (!saving) setEditing(false);
  };

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: name === "account_number" ? value.replace(/\D/g, "") : value,
    }));
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;

    const bank_name = form.bank_name.trim();
    const account_name = form.account_name.replace(/\s+/g, " ").trim();
    const account_number = form.account_number;

    if (bank_name.length < 2 || bank_name.length > 100) {
      setError("Bank name must be between 2 and 100 characters.");
      return;
    }

    if (account_name.length < 2 || account_name.length > 150) {
      setError("Account name must be between 2 and 150 characters.");
      return;
    }

    if (!/^\d{10}$/.test(account_number)) {
      setError("Account number must be exactly 10 digits.");
      return;
    }

    if (needsConfirm && !confirmed) {
      setError("Please confirm that you understand before saving.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const response = await settlementService.saveBank({
        bank_name,
        account_name,
        account_number,
      });

      showToast(response?.message || "Bank details saved.", "success");
      await load();
      setEditing(false);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to save your bank details. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl">
      <PageHeading
        title="My account"
        subtitle="The account your refunds are sent to."
      />

      <AccountNav />

      <div className="space-y-5">
        <ErrorBanner message={loadError} onRetry={load} />

        {!bank && !loadError && (
          <p className="text-sm text-text-muted">Loading your details...</p>
        )}

        {bank &&
          (bank.has_details ? (
            <div className="rounded-3xl bg-primary-dark p-5 text-white shadow-lg shadow-primary-dark/20 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold text-white/70">
                  Refund account
                </p>
                <Landmark size={22} className="text-white/80" />
              </div>
              <p className="mt-6 break-all font-mono text-2xl tracking-widest">
                {bank.account_number_masked}
              </p>
              <div className="mt-6 flex items-end justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[11px] text-white/60">Account name</p>
                  <p className="break-words text-sm font-bold">
                    {bank.account_name}
                  </p>
                </div>
                <p className="shrink-0 text-right text-sm font-extrabold">
                  {bank.bank_name}
                </p>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={Landmark}
              title="No bank details yet"
              message="Add them so any refund can be paid without delay."
            />
          ))}

        {bank && (
          <>
            <p className="px-1 text-xs text-text-muted">
              Withdrawal refunds are paid to this account. For your security
              only the last 4 digits are shown.
            </p>
            <button
              type="button"
              onClick={startEditing}
              className={`w-full ${primaryButtonClass}`}
            >
              {bank.has_details ? "Update bank details" : "Add bank details"}
            </button>
          </>
        )}
      </div>

      <Modal
        isOpen={editing && Boolean(bank)}
        onClose={closeEditing}
        title={bank?.has_details ? "Update bank details" : "Add bank details"}
        description="Withdrawal refunds are paid to this account."
        size="sm"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBanner message={error} />

          {needsConfirm && (
            <div
              role="alert"
              className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
            >
              {bank?.has_open_payout === true
                ? "You have a withdrawal or refund in progress. An admin pays it to the details saved at that moment, so check every field carefully."
                : "We couldn't check whether a refund is in progress. If one is, it will be paid to the details you save now, so check every field carefully."}
            </div>
          )}

          <Field label="Bank name" htmlFor="bank_name">
            <input
              id="bank_name"
              name="bank_name"
              type="text"
              value={form.bank_name}
              onChange={handleChange}
              maxLength={100}
              disabled={saving}
              required
              className={inputClass}
            />
          </Field>

          <Field label="Account name" htmlFor="account_name">
            <input
              id="account_name"
              name="account_name"
              type="text"
              value={form.account_name}
              onChange={handleChange}
              maxLength={150}
              disabled={saving}
              required
              className={inputClass}
            />
          </Field>

          <Field label="Account number" htmlFor="account_number">
            <input
              id="account_number"
              name="account_number"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={form.account_number}
              onChange={handleChange}
              maxLength={10}
              placeholder="10-digit account number"
              disabled={saving}
              required
              className={inputClass}
            />
            {bank?.has_details && (
              <p className="mt-1.5 text-xs text-text-muted">
                Re-enter the full number to save changes. It currently ends in{" "}
                {String(bank.account_number_masked || "").slice(-4)}.
              </p>
            )}
          </Field>

          {needsConfirm && (
            <label className="flex cursor-pointer items-start gap-3 text-sm text-text">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                disabled={saving}
                className="mt-0.5 h-5 w-5 shrink-0 accent-primary-dark"
              />
              I understand that refunds are paid to the details I save now.
            </label>
          )}

          <button
            type="submit"
            disabled={saving}
            className={`w-full ${primaryButtonClass}`}
          >
            {saving && <Loader2 size={17} className="animate-spin" />}
            {saving ? "Saving..." : "Save bank details"}
          </button>
        </form>
      </Modal>
    </div>
  );
}