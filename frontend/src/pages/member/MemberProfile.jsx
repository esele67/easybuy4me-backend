
import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil } from "lucide-react";

import AccountNav from "../../components/member/AccountNav";
import AppearanceCard from "../../components/member/AppearanceCard";
import Modal from "../../components/ui/Modal";
import {
  Card,
  ErrorBanner,
  PageHeading,
  Pill,
} from "../../components/member/ui";
import {
  Field,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "../../components/member/controls";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import authService from "../../services/authService";
import { formatDate, formatRole } from "../../utils/account";

function InfoRow({ label, children }) {
  return (
    <div className="flex flex-col gap-1 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <dt className="text-sm text-text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-sm font-bold text-text">
        {children}
      </dd>
    </div>
  );
}

export default function MemberProfile() {
  const { user, updateProfile, syncUser } = useAuth();
  const { showToast } = useToast();

  const [security, setSecurity] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ full_name: "", phone: "" });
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
  const initial = savedName.trim().charAt(0).toUpperCase() || "U";

  const cleanName = draft.full_name.replace(/\s+/g, " ").trim();
  const cleanPhone = draft.phone.trim();
  const dirty = cleanName !== savedName || cleanPhone !== savedPhone;

  const openEdit = () => {
    setDraft({ full_name: savedName, phone: savedPhone });
    setError("");
    setEditing(true);
  };

  const closeEdit = () => {
    if (!saving) setEditing(false);
  };

  const handleChange = (event) => {
    setDraft((previous) => ({
      ...previous,
      [event.target.name]: event.target.value,
    }));
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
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
      setEditing(false);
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
    <div className="mx-auto w-full max-w-2xl">
      <PageHeading
        title="My account"
        subtitle="Your personal details and how you sign in."
      />

      <AccountNav />

      <div className="space-y-6">
        <ErrorBanner message={loadError} onRetry={load} />

        <Card className="flex items-center gap-4 p-5">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary-dark text-2xl font-extrabold text-white">
            {initial}
          </span>
          <div className="min-w-0 flex-1">
            <p className="break-words text-lg font-extrabold text-text">
              {savedName || "Member"}
            </p>
            <p className="break-all text-sm text-text-muted">{user?.email}</p>
            {security && (
              <div className="mt-2">
                <Pill tone={security.email_verified ? "green" : "amber"}>
                  {security.email_verified
                    ? "Email verified"
                    : "Email not verified"}
                </Pill>
              </div>
            )}
          </div>
        </Card>

        <section>
          <h2 className="mb-2 px-1 text-xs font-extrabold uppercase tracking-wider text-text-muted">
            Personal information
          </h2>
          <Card className="overflow-hidden">
            <dl className="divide-y divide-line">
              <InfoRow label="Full name">{savedName || "—"}</InfoRow>
              <InfoRow label="Phone number">{savedPhone || "—"}</InfoRow>
            </dl>
            <div className="border-t border-line p-4">
              <button
                type="button"
                onClick={openEdit}
                className={`w-full ${secondaryButtonClass}`}
              >
                <Pencil size={16} />
                Edit details
              </button>
            </div>
          </Card>
        </section>

        <section>
          <h2 className="mb-2 px-1 text-xs font-extrabold uppercase tracking-wider text-text-muted">
            Account details
          </h2>
          <Card className="overflow-hidden">
            <dl className="divide-y divide-line">
              <InfoRow label="Email address">
                <span className="break-all">{user?.email}</span>
              </InfoRow>
              <InfoRow label="Role">
                <span className="capitalize">{formatRole(user?.role)}</span>
              </InfoRow>
              <InfoRow label="Account status">
                <Pill tone={user?.status === "active" ? "green" : "red"}>
                  <span className="capitalize">{user?.status}</span>
                </Pill>
              </InfoRow>
              <InfoRow label="Member since">
                {formatDate(user?.created_at)}
              </InfoRow>
            </dl>
          </Card>
          <p className="mt-2 px-1 text-xs text-text-muted">
            Your email is used to sign in and to link Google, so it can't be
            edited here.
          </p>
        </section>

        {/* Appearance settings */}
        <AppearanceCard />
      </div>

      <Modal
        isOpen={editing}
        onClose={closeEdit}
        title="Edit details"
        description="Update your name and phone number."
        size="sm"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBanner message={error} />

          <Field label="Full name" htmlFor="full_name">
            <input
              id="full_name"
              name="full_name"
              type="text"
              value={draft.full_name}
              onChange={handleChange}
              autoComplete="name"
              maxLength={150}
              disabled={saving}
              required
              className={inputClass}
            />
          </Field>

          <Field label="Phone number" htmlFor="phone">
            <input
              id="phone"
              name="phone"
              type="tel"
              value={draft.phone}
              onChange={handleChange}
              autoComplete="tel"
              maxLength={30}
              placeholder="e.g. 08012345678"
              disabled={saving}
              required
              className={inputClass}
            />
            <p className="mt-1.5 text-xs text-text-muted">
              Nigerian numbers are saved as +234XXXXXXXXXX. Each phone number
              can belong to one account.
            </p>
          </Field>

          <button
            type="submit"
            disabled={saving || !dirty}
            className={`w-full ${primaryButtonClass}`}
          >
            {saving && <Loader2 size={17} className="animate-spin" />}
            {saving ? "Saving..." : "Save changes"}
          </button>
        </form>
      </Modal>
    </div>
  );
}
