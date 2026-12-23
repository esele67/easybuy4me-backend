import { useCallback, useEffect, useState } from "react";
import AccountTabs from "../../components/account/AccountTabs";
import ProfilePicture from "../../components/account/ProfilePicture";
import StatusBadge from "../../components/account/StatusBadge";
import { AuthError } from "../../components/auth/AuthControls";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import authService from "../../services/authService";
import {
  accountCard,
  fieldInput,
  fieldLabel,
  formatDate,
  formatRole,
  primaryButton,
  secondaryButton,
} from "../../utils/account";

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

export default function MyProfile() {
  const { user, updateProfile, syncUser } = useAuth();
  const { showToast } = useToast();

  const [security, setSecurity] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [draft, setDraft] = useState(null); // null = nothing being edited
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Always show the latest data from the server.
  const load = useCallback(async () => {
    try {
      const response = await authService.getMyProfile();

      syncUser(response.data.user);
      setSecurity(response.data.security);
      setLoadError("");
    } catch (err) {
      setLoadError(
        err.response?.data?.message ||
          "We couldn't refresh your profile. Showing the last known details."
      );
    }
  }, [syncUser]);

  useEffect(() => {
    load();
  }, [load]);

  const savedName = user?.full_name || "";
  const savedPhone = user?.phone || "";
  const values = draft ?? { full_name: savedName, phone: savedPhone };
  const cleanName = values.full_name.replace(/\s+/g, " ").trim();
  const cleanPhone = values.phone.trim();
  const dirty =
    Boolean(draft) && (cleanName !== savedName || cleanPhone !== savedPhone);

  const handleChange = (e) => {
    setDraft({ ...values, [e.target.name]: e.target.value });
    setError("");
  };

  const handleCancel = () => {
    setDraft(null);
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving || !dirty) return;

    const changes = {};
    if (cleanName !== savedName) changes.full_name = cleanName;
    if (cleanPhone !== savedPhone) changes.phone = cleanPhone;

    if (
      changes.full_name !== undefined &&
      (cleanName.length < 2 || cleanName.length > 150)
    ) {
      setError("Full name must be between 2 and 150 characters.");
      return;
    }

    if (changes.phone !== undefined && !cleanPhone) {
      setError("Phone number is required.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      await updateProfile(changes);
      setDraft(null);
      showToast("Profile updated.", "success");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Couldn't update your profile. Please try again."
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
          Your personal details and how you sign in.
        </p>
      </div>

      <AccountTabs />

      {loadError && (
        <p
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
        >
          {loadError}{" "}
          <button type="button" onClick={load} className="font-bold underline">
            Try again
          </button>
        </p>
      )}

      <section className={accountCard}>
        <ProfilePicture
          initials={savedName.trim().charAt(0).toUpperCase() || "U"}
          primaryClassName={primaryButton}
          secondaryClassName={secondaryButton}
        >
          <h2 className="text-lg font-extrabold text-text">Profile picture</h2>
          <p className="mt-1 text-sm text-text-muted">
            JPEG, PNG or WebP, up to 5 MB.
          </p>
        </ProfilePicture>
      </section>

      <section className={accountCard}>
        <h2 className="text-lg font-extrabold text-text">
          Personal information
        </h2>
        <p className="mt-1 text-sm text-text-muted">
          Update your name and phone number.
        </p>

        <div className="mt-4">
          <AuthError message={error} />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="full_name" className={fieldLabel}>
              Full name
            </label>
            <input
              id="full_name"
              name="full_name"
              type="text"
              value={values.full_name}
              onChange={handleChange}
              autoComplete="name"
              maxLength={150}
              disabled={saving}
              required
              className={fieldInput}
            />
          </div>

          <div>
            <label htmlFor="phone" className={fieldLabel}>
              Phone number
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              value={values.phone}
              onChange={handleChange}
              autoComplete="tel"
              maxLength={30}
              placeholder="e.g. 08012345678"
              disabled={saving}
              required
              className={fieldInput}
            />
            <p className="mt-1.5 text-xs text-text-muted">
              Nigerian numbers are saved as +234XXXXXXXXXX. Each phone number
              can belong to one account.
            </p>
          </div>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={handleCancel}
              disabled={saving || !draft}
              className={secondaryButton}
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving || !dirty}
              className={primaryButton}
            >
              {saving && (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              )}
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>
      </section>

      <section className={accountCard}>
        <h2 className="text-lg font-extrabold text-text">Account details</h2>
        <p className="mt-1 text-sm text-text-muted">
          These can't be changed here.
        </p>

        <dl className="mt-3 divide-y divide-line">
          <DetailRow label="Email address">
            <span className="flex flex-wrap items-center gap-2">
              <span className="break-all">{user?.email}</span>
              {security && (
                <StatusBadge tone={security.email_verified ? "green" : "amber"}>
                  {security.email_verified ? "Verified" : "Not verified"}
                </StatusBadge>
              )}
            </span>
          </DetailRow>

          <DetailRow label="Role">
            <span className="capitalize">{formatRole(user?.role)}</span>
          </DetailRow>

          <DetailRow label="Account status">
            <StatusBadge tone={user?.status === "active" ? "green" : "red"}>
              <span className="capitalize">{user?.status}</span>
            </StatusBadge>
          </DetailRow>

          <DetailRow label="Member since">{formatDate(user?.created_at)}</DetailRow>
        </dl>

        <p className="mt-3 text-xs text-text-muted">
          Your email is used to sign in and to link Google, so it can't be
          edited here.
        </p>
      </section>
    </div>
  );
}