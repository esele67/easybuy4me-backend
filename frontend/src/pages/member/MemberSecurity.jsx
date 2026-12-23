import { useEffect, useState } from "react";
import { KeyRound, Lock, Mail } from "lucide-react";

import AccountNav from "../../components/member/AccountNav";
import Modal from "../../components/ui/Modal";
import {
  Card,
  PageHeading,
  Pill,
} from "../../components/member/ui";
import { primaryButtonClass } from "../../components/member/controls";
import {
  AuthError,
  AuthField,
  SubmitButton,
} from "../../components/auth/AuthControls";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import authService from "../../services/authService";
import { formatDate } from "../../utils/account";
import { getPasswordErrors } from "../../utils/passwordPolicy";
import PasswordChecklist from "../../components/auth/PasswordChecklist";

const emptyForm = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

function MethodRow({ label, detail, children }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3.5">
      <div className="min-w-0">
        <p className="text-sm font-bold text-text">{label}</p>
        {detail && <p className="text-xs text-text-muted">{detail}</p>}
      </div>
      {children}
    </div>
  );
}

function SignInMethods({ hasPassword, security }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-xs font-extrabold uppercase tracking-wider text-text-muted">
        Sign-in methods
      </h2>
      <Card className="divide-y divide-line overflow-hidden">
        <MethodRow label="Email and password">
          <Pill tone={hasPassword ? "green" : "gray"}>
            {hasPassword ? "Enabled" : "Not set up"}
          </Pill>
        </MethodRow>

        {security && (
          <>
            <MethodRow
              label="Google"
              detail={
                security.google_linked
                  ? `Linked on ${formatDate(security.google_linked_at)}`
                  : "Continue with Google on the sign-in page, using this email, to link it."
              }
            >
              <Pill tone={security.google_linked ? "green" : "gray"}>
                {security.google_linked ? "Linked" : "Not linked"}
              </Pill>
            </MethodRow>

            <MethodRow label="Email verification">
              <Pill tone={security.email_verified ? "green" : "amber"}>
                {security.email_verified ? "Verified" : "Not verified"}
              </Pill>
            </MethodRow>
          </>
        )}
      </Card>

      {security && !security.email_verified && hasPassword && (
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          Your email address hasn't been verified yet. It becomes verified when
          you complete a password reset by email, and verification is required
          before Google sign-in can be linked to this account.
        </p>
      )}
    </section>
  );
}

function ChangePasswordForm({ applySessionTokens, showToast, onDone }) {
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;

    setError("");

    const [problem] = getPasswordErrors(form.newPassword);
    if (problem) {
      setError(problem);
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
      onDone();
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
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <AuthError message={error} />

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
        required
      />

      <PasswordChecklist password={form.newPassword} confirm={form.confirmPassword} />

      <SubmitButton loading={submitting} loadingText="Saving...">
        Change Password
      </SubmitButton>
    </form>
  );
}

function SetPasswordCard({ email, showToast }) {
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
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
    <Card className="p-5">
      <h2 className="text-lg font-extrabold text-text">Set a password</h2>
      <p className="mt-1 text-sm text-text-muted">
        Your account signs in with Google, so it has no password. You don't need
        one. If you'd also like to sign in with your email and a password, we'll
        email a verification link to confirm it's really you.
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
    </Card>
  );
}

export default function MemberSecurity() {
  const { user, applySessionTokens, syncUser } = useAuth();
  const { showToast } = useToast();
  const [security, setSecurity] = useState(null);
  const [changing, setChanging] = useState(false);

  // Google-link and email-verification status come from the server.
  useEffect(() => {
    let active = true;

    authService
      .getMyProfile()
      .then((response) => {
        if (!active) return;
        syncUser(response.data.user);
        setSecurity(response.data.security);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [syncUser]);

  // Treat anything other than an explicit "false" as having a password.
  const hasPassword = user?.has_password !== false;

  return (
    <div className="mx-auto w-full max-w-2xl">
      <PageHeading
        title="My account"
        subtitle="Manage how you sign in to EasyBuy4Me."
      />

      <AccountNav />

      <div className="space-y-6">
        <SignInMethods hasPassword={hasPassword} security={security} />

        {hasPassword ? (
          <>
            <Card className="p-5">
              <h2 className="text-lg font-extrabold text-text">Password</h2>
              <p className="mt-1 text-sm text-text-muted">
                Enter your current password, then choose a new one. Other
                devices will be signed out.
              </p>
              <button
                type="button"
                onClick={() => setChanging(true)}
                className={`mt-4 w-full ${primaryButtonClass}`}
              >
                <KeyRound size={17} />
                Change password
              </button>
            </Card>

            <Modal
              isOpen={changing}
              onClose={() => setChanging(false)}
              title="Change password"
              description="Other devices will be signed out."
              size="sm"
            >
              <ChangePasswordForm
                applySessionTokens={applySessionTokens}
                showToast={showToast}
                onDone={() => setChanging(false)}
              />
            </Modal>
          </>
        ) : (
          <SetPasswordCard email={user?.email} showToast={showToast} />
        )}
      </div>
    </div>
  );
}