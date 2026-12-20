// pages/auth/Login.jsx
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Lock, User } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import AuthLayout from "../../components/auth/AuthLayout";
import SocialButtons from "../../components/auth/SocialButtons";
import {
  AuthError,
  AuthField,
  SubmitButton,
} from "../../components/auth/AuthControls";
import { rememberRole } from "../../hooks/useAuthTheme";
import {
  clearNewSignup,
  getLandingPath,
} from "../../utils/onboarding";

const REMEMBER_KEY = "easybuy4me_remembered_email";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState(() => ({
    email: localStorage.getItem(REMEMBER_KEY) || "",
    password: "",
  }));

  const [remember, setRemember] = useState(() =>
    Boolean(localStorage.getItem(REMEMBER_KEY))
  );

  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      clearNewSignup();

      const loggedInUser = await login(form, remember);

      // So the next visit to the sign-in pages matches this account's theme
      rememberRole(loggedInUser);

      if (remember) {
        localStorage.setItem(REMEMBER_KEY, form.email);
      } else {
        localStorage.removeItem(REMEMBER_KEY);
      }

      const hasPhone = Boolean(
        String(loggedInUser?.phone || "").trim()
      );

      if (!hasPhone) {
        navigate("/onboarding", { replace: true });
      } else {
        navigate(
          location.state?.from || getLandingPath(loggedInUser),
          { replace: true }
        );
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Login failed. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome Back"
      subtitle="Sign in to your account to continue"
    >
      <AuthError message={error} />

      <form
        onSubmit={handleSubmit}
        className="space-y-3.5 lg:[@media(max-height:760px)]:space-y-3"
      >
        <AuthField
          label="Email Address"
          name="email"
          type="email"
          icon={User}
          value={form.email}
          onChange={handleChange}
          autoComplete="email"
          required
        />

        <AuthField
          label="Password"
          name="password"
          type="password"
          icon={Lock}
          value={form.password}
          onChange={handleChange}
          autoComplete="current-password"
          required
        />

        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <label className="flex cursor-pointer items-center gap-2 text-text-muted">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4.5 w-4.5 accent-primary-dark"
            />
            Remember me
          </label>

          <Link
            to="/forgot-password"
            className="font-semibold text-primary hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <SubmitButton loading={submitting} loadingText="Signing in...">
          Login
        </SubmitButton>
      </form>

      <SocialButtons onError={setError} remember={remember} />

      <p className="mt-4 text-center text-sm text-text-muted lg:[@media(max-height:760px)]:mt-3">
        Don't have an account?{" "}
        <Link
          to="/register"
          state={location.state}
          className="ml-1 font-bold text-primary hover:underline"
        >
          Sign Up
        </Link>
      </p>
    </AuthLayout>
  );
}