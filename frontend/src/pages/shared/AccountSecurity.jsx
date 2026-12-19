import { useState } from "react";
import { Lock, Mail } from "lucide-react";
import {
  AuthError,
  AuthField,
  SubmitButton,
} from "../../components/auth/AuthControls";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import authService from "../../services/authService";

const card =
  "rounded-2xl border border-line bg-cream p-5 shadow-sm sm:p-6";

const emptyForm = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

function ChangePasswordCard({ applySessionTokens, showToast }) {
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setError("");

    if (form.newPassword.length < 8 || form.newPassword.length > 128) {
      setError("New password must be between 8 and 128 characters.");
      return;
    }

    if (form.newPassword !== form.confirmPassword) {
      setError("New passwords do not match.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await authService.changePassword(
        form.currentPassword,
        form.newPassword
      );

      // Keep this device signed in with the fresh tokens. Other devices are
      // signed out by the server.
      applySessionTokens(response.data);
      setForm(emptyForm);
      showToast(
        "Password changed. Other devices have been signed out.",
        "success"
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Couldn't change your password. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className={card}>
      <h2 className="text-lg font-extrabold text-text">Change Password</h2>
      <p className="mt-1 text-sm text-text-muted">
        Enter your current password, then choose a new one. Other devices will
        be signed out.
      </p>

      <div className="mt-4">
        <AuthError message={error} />
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <AuthField
          label="Current Password"
          name="currentPassword"
          type="password"
          icon={Lock}
          value={form.currentPassword}
          onChange={handleChange}
          autoComplete="current-password"
          required
        />

        <AuthField
          label="New Password"
          name="newPassword"
          type="password"
          icon={Lock}
          value={form.newPassword}
          onChange={handleChange}
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          required
        />

        <AuthField
          label="Confirm New Password"
          name="confirmPassword"
          type="password"
          icon={Lock}
          value={form.confirmPassword}
          onChange={handleChange}
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          required
        />

        <p className="text-xs text-text-muted">Use 8 to 128 characters.</p>

        <SubmitButton loading={submitting} loadingText="Saving...">
          Change Password
        </SubmitButton>
      </form>
    </section>
  );
}

function SetPasswordCard({ email, showToast }) {
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setError("");
    setSubmitting(true);

    try {
      await authService.requestPasswordSetup();
      setSent(true);
      showToast("Verification link sent. Check your inbox.", "success");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Couldn't send the verification link. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className={card}>
      <h2 className="text-lg font-extrabold text-text">Set a Password</h2>
      <p className="mt-1 text-sm text-text-muted">
        Your account signs in with Google, so it has no password. You don't
        need one. If you'd also like to sign in with your email and a password,
        we'll email a verification link to confirm it's really you.
      </p>

      <div className="mt-4 flex items-center gap-2 rounded-xl bg-blush p-3 text-sm text-primary-dark">
        <Mail size={18} className="shrink-0" />
        <span className="min-w-0 break-all font-semibold">{email}</span>
      </div>

      <div className="mt-4">
        <AuthError message={error} />
      </div>

      {sent && (
        <div
          role="status"
          className="mb-3 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800"
        >
          We've sent a link to your email. It expires in 30 minutes. After you
          set a password you'll be signed out, and you can sign in with either
          method.
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <SubmitButton loading={submitting} loadingText="Sending...">
          {sent ? "Send a new link" : "Send verification link"}
        </SubmitButton>
      </form>
    </section>
  );
}

export default function AccountSecurity() {
  const { user, applySessionTokens } = useAuth();
  const { showToast } = useToast();

  // Treat anything other than an explicit "false" as having a password.
  const hasPassword = user?.has_password !== false;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-text">
          Account Security
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          Manage how you sign in to EasyBuy4Me.
        </p>
      </div>

      {hasPassword ? (
        <ChangePasswordCard
          applySessionTokens={applySessionTokens}
          showToast={showToast}
        />
      ) : (
        <SetPasswordCard email={user?.email} showToast={showToast} />
      )}
    </div>
  );
}