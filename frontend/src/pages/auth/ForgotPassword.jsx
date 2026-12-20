// pages/auth/ForgotPassword.jsx
import { useState } from "react";
import { Link } from "react-router-dom";
import { Mail } from "lucide-react";
import AuthLayout from "../../components/auth/AuthLayout";
import {
  AuthError,
  AuthField,
  SubmitButton,
} from "../../components/auth/AuthControls";
import authService from "../../services/authService";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sentMessage, setSentMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setError("");
    setSubmitting(true);

    try {
      const response = await authService.forgotPassword(email.trim());

      setSentMessage(
        response?.message ||
          "If an account exists for that email, we've sent instructions to it."
      );
    } catch (err) {
      const status = err.response?.status;
      const message =
        err.response?.data?.message ||
        "Something went wrong. Please check your connection and try again.";

      setError(
        status === 503
          ? `${message} If you need urgent access, please contact your EasyBuy4Me administrator.`
          : message
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (sentMessage) {
    return (
      <AuthLayout
        title="Check Your Email"
        subtitle="Follow the link we sent to reset your password"
        showTabs={false}
      >
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800 dark:border-green-500/30"
        >
          {sentMessage}
        </div>

        <p className="mt-3 text-sm text-text-muted">
          The link expires in 30 minutes and can only be used once. If nothing
          arrives within a few minutes, check your spam folder.
        </p>

        <button
          type="button"
          onClick={() => {
            setSentMessage("");
            setEmail("");
          }}
          className="mt-4 h-12 w-full rounded-xl border border-line bg-white/60 text-sm font-bold text-primary-dark transition hover:bg-[#f3e8e1] dark:bg-fill dark:text-text dark:hover:bg-white/10"
        >
          Use a different email
        </button>

        <Link
          to="/login"
          className="mt-3 flex h-12 items-center justify-center rounded-xl bg-primary-dark font-bold text-white hover:bg-sidebar"
        >
          Back to Login
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Forgot Password?"
      subtitle="Enter your email and we'll send you a reset link"
      showTabs={false}
    >
      <AuthError message={error} />

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <AuthField
          label="Email Address"
          name="email"
          type="email"
          icon={Mail}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />

        <SubmitButton loading={submitting} loadingText="Sending link...">
          Send Reset Link
        </SubmitButton>
      </form>

      <Link
        to="/login"
        className="mt-4 block text-center text-sm font-bold text-primary hover:underline"
      >
        Back to Login
      </Link>
    </AuthLayout>
  );
}