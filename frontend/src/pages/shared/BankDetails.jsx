import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import AccountTabs from "../../components/account/AccountTabs";
import { AuthError } from "../../components/auth/AuthControls";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import authService from "../../services/authService";
import settlementService from "../../services/settlementService";
import {
  accountCard,
  canManageBank,
  fieldInput,
  fieldLabel,
  primaryButton,
  secondaryButton,
} from "../../utils/account";

const EMPTY_FORM = { bank_name: "", account_name: "", account_number: "" };

function DetailRow({ label, children }) {
  return (
    <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <dt className="text-sm font-semibold text-text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-sm font-bold text-text">
        {children}
      </dd>
    </div>
  );
}

export default function BankDetails() {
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
      account_number: "", // never pre-filled: the full number is not sent to this page
    });
    setConfirmed(false);
    setError("");
    setEditing(true);
  };

  const cancelEditing = () => {
    setEditing(false);
    setError("");
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm({
      ...form,
      [name]: name === "account_number" ? value.replace(/\D/g, "") : value,
    });
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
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
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-text">
          My Account
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          The account your refunds are sent to.
        </p>
      </div>

      <AccountTabs />

      <section className={accountCard}>
        <h2 className="text-lg font-extrabold text-text">Bank details</h2>
        <p className="mt-1 text-sm text-text-muted">
          Withdrawal refunds are paid to this account. For your security only
          the last 4 digits are shown.
        </p>

        {loadError && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
          >
            {loadError}{" "}
            <button type="button" onClick={load} className="font-bold underline">
              Try again
            </button>
          </p>
        )}

        {!bank && !loadError && (
          <p className="mt-4 text-sm text-text-muted">Loading your details...</p>
        )}

        {bank && !editing && (
          <>
            {bank.has_details ? (
              <dl className="mt-3 divide-y divide-line">
                <DetailRow label="Bank">{bank.bank_name}</DetailRow>
                <DetailRow label="Account name">{bank.account_name}</DetailRow>
                <DetailRow label="Account number">
                  <span className="font-mono tracking-wider">
                    {bank.account_number_masked}
                  </span>
                </DetailRow>
              </dl>
            ) : (
              <p className="mt-4 rounded-xl bg-blush p-4 text-sm text-primary-dark">
                You haven't added bank details yet. Add them so any refund can
                be paid without delay.
              </p>
            )}

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={startEditing}
                className={primaryButton}
              >
                {bank.has_details ? "Update bank details" : "Add bank details"}
              </button>
            </div>
          </>
        )}

        {bank && editing && (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <AuthError message={error} />

            {needsConfirm && (
              <div
                role="alert"
                className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
              >
                {bank.has_open_payout === true
                  ? "You have a withdrawal or refund in progress. An admin pays it to the details saved at that moment, so check every field carefully."
                  : "We couldn't check whether a refund is in progress. If one is, it will be paid to the details you save now, so check every field carefully."}
              </div>
            )}

            <div>
              <label htmlFor="bank_name" className={fieldLabel}>
                Bank name
              </label>
              <input
                id="bank_name"
                name="bank_name"
                type="text"
                value={form.bank_name}
                onChange={handleChange}
                maxLength={100}
                disabled={saving}
                required
                className={fieldInput}
              />
            </div>

            <div>
              <label htmlFor="account_name" className={fieldLabel}>
                Account name
              </label>
              <input
                id="account_name"
                name="account_name"
                type="text"
                value={form.account_name}
                onChange={handleChange}
                maxLength={150}
                disabled={saving}
                required
                className={fieldInput}
              />
            </div>

            <div>
              <label htmlFor="account_number" className={fieldLabel}>
                Account number
              </label>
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
                className={fieldInput}
              />
              {bank.has_details && (
                <p className="mt-1.5 text-xs text-text-muted">
                  Re-enter the full number to save changes. It currently ends
                  in {String(bank.account_number_masked || "").slice(-4)}.
                </p>
              )}
            </div>

            {needsConfirm && (
              <label className="flex cursor-pointer items-start gap-2 text-sm text-text">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  disabled={saving}
                  className="mt-0.5 h-4.5 w-4.5 accent-primary-dark"
                />
                I understand that refunds are paid to the details I save now.
              </label>
            )}

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={cancelEditing}
                disabled={saving}
                className={secondaryButton}
              >
                Cancel
              </button>

              <button type="submit" disabled={saving} className={primaryButton}>
                {saving && (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                )}
                {saving ? "Saving..." : "Save bank details"}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}