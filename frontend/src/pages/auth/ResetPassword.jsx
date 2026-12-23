import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Lock } from "lucide-react";
import AuthLayout from "../../components/auth/AuthLayout";
import {
  AuthError,
  AuthField,
  SubmitButton,
} from "../../components/auth/AuthControls";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import authService from "../../services/authService";
import { getPasswordErrors } from "../../utils/passwordPolicy";
import PasswordChecklist from "../../components/auth/PasswordChecklist";

// The token arrives in the URL fragment (#token=...) so it is never sent to a
// server or in a Referer header. It is read once, then removed from the
// address bar.
const readTokenFromHash = () => {
  try {
    return (
      new URLSearchParams(window.location.hash.replace(/^#/, "")).get(
        "token"
      ) || ""
    );
  } catch {
    return "";
  }
};

export default function ResetPassword() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { showToast } = useToast();

  const [token] = useState(readTokenFromHash);
  const [status, setStatus] = useState("checking"); // checking | ready | invalid | error
  const [purpose, setPurpose] = useState("reset"); // reset | set
  const [form, setForm] = useState({ password: "", confirmPassword: "" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Remove the token from the address bar straight away.
  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search
      );
    }
  }, []);

  // Check the link before showing the form.
  useEffect(() => {
    if (!token) {
      setStatus("invalid");
      return undefined;
    }

    let cancelled = false;

    authService
      .validateResetToken(token)
      .then((response) => {
        if (cancelled) return;
        setPurpose(response?.data?.purpose === "set" ? "set" : "reset");
        setStatus("ready");
      })
      .catch((err) => {
        if (cancelled) return;

        if (err.response?.status === 400) {
          setStatus("invalid");
        } else {
          setError(
            err.response?.data?.message ||
              "We couldn't check your link. Please check your connection and try again."
          );
          setStatus("error");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setError("");

    const [problem] = getPasswordErrors(form.password);
    if (problem) {
      setError(problem);
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);

    try {
      await authService.resetPassword(token, form.password);

      // Every earlier session is now invalid, so clear anything stored in this
      // browser and send the user to sign in.
      await logout();

      showToast(
        purpose === "set"
          ? "Password set. You can now sign in with your email and password."
          : "Password updated. Please sign in with your new password.",
        "success"
      );

      navigate("/login", { replace: true });
    } catch (err) {
      const message =
        err.response?.data?.message ||
        "Something went wrong. Please try again.";

      if (/invalid or has expired/i.test(message)) {
        setStatus("invalid");
      } else {
        setError(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (status === "checking") {
    return (
      <AuthLayout
        title="Checking Your Link"
        subtitle="One moment please"
        showTabs={false}
      >
        <p className="text-sm text-text-muted">Checking your reset link...</p>
      </AuthLayout>
    );
  }

  if (status === "invalid" || status === "error") {
    return (
      <AuthLayout
        title={status === "invalid" ? "Link Not Valid" : "Something Went Wrong"}
        subtitle={
          status === "invalid"
            ? "This link is invalid, has expired, or was already used"
            : "We couldn't check your link"
        }
        showTabs={false}
      >
        {status === "error" && <AuthError message={error} />}

        <Link
          to="/forgot-password"
          className="flex h-12 items-center justify-center rounded-xl bg-primary-dark font-bold text-white hover:bg-sidebar"
        >
          Request a new link
        </Link>

        <Link
          to="/login"
          className="mt-3 block text-center text-sm font-bold text-primary hover:underline"
        >
          Back to Login
        </Link>
      </AuthLayout>
    );
  }

  const isSet = purpose === "set";

  return (
    <AuthLayout
      title={isSet ? "Set Your Password" : "Reset Password"}
      subtitle={
        isSet
          ? "Choose a password for signing in with your email"
          : "Choose a new password for your account"
      }
      showTabs={false}
    >
      <AuthError message={error} />

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <AuthField
          label="New Password"
          name="password"
          type="password"
          icon={Lock}
          value={form.password}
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

        <PasswordChecklist password={form.password} confirm={form.confirmPassword} />
        <p className="text-xs text-text-muted">You'll be asked to sign in again afterwards.</p>

        <SubmitButton loading={submitting} loadingText="Saving...">
          {isSet ? "Set Password" : "Reset Password"}
        </SubmitButton>
      </form>
    </AuthLayout>
  );
}