import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Lock, Mail, Phone, User } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import AuthLayout from "../../components/auth/AuthLayout";
import SocialButtons from "../../components/auth/SocialButtons";
import {
  AuthError,
  AuthField,
  SubmitButton,
} from "../../components/auth/AuthControls";
import PasswordChecklist from "../../components/auth/PasswordChecklist";
import { getPasswordErrors } from "../../utils/passwordPolicy";
import { clearNewSignup, markNewSignup } from "../../utils/onboarding";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // Turns on the first time the password field is selected, then stays on.
  const [showRules, setShowRules] = useState(false);

  const passwordsMatch = form.password === form.confirmPassword;

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const [problem] = getPasswordErrors(form.password);
    if (problem) {
      setShowRules(true);
      setError(problem);
      return;
    }

    if (!passwordsMatch) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);

    try {
      const { confirmPassword, ...details } = form;

      // Set before register so the redirect already knows this is a new signup.
      markNewSignup(); // pending: we don't know the new user's id yet
      const newUser = await register(details);
      markNewSignup(newUser); // now tied to this exact account
      // New signups always start with the onboarding screens.
      navigate("/onboarding", { replace: true });
    } catch (err) {
      clearNewSignup();
      setError(
        err.response?.data?.message || "Registration failed. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Create Account"
      subtitle="Join EasyBuy4Me and start buying together"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5 lg:[@media(max-height:760px)]:space-y-2.5">
        <AuthField
          label="Full Name"
          name="full_name"
          icon={User}
          value={form.full_name}
          onChange={handleChange}
          autoComplete="name"
          required
        />

        <AuthField
          label="Email Address"
          name="email"
          type="email"
          icon={Mail}
          value={form.email}
          onChange={handleChange}
          autoComplete="email"
          required
        />

        <AuthField
          label="Phone"
          name="phone"
          type="tel"
          icon={Phone}
          value={form.phone}
          onChange={handleChange}
          autoComplete="tel"
        />

        <AuthField
          label="Password"
          name="password"
          type="password"
          icon={Lock}
          value={form.password}
          onChange={handleChange}
          onFocus={() => setShowRules(true)}
          autoComplete="new-password"
          required
        />

        {showRules && <PasswordChecklist password={form.password} />}

        <AuthField
          label="Confirm Password"
          name="confirmPassword"
          type="password"
          icon={Lock}
          value={form.confirmPassword}
          onChange={handleChange}
          autoComplete="new-password"
          required
        />

        {form.confirmPassword && (
          <p
            role="status"
            className={`text-xs font-bold ${
              passwordsMatch
                ? "text-green-700 dark:text-green-400"
                : "text-red-600"
            }`}
          >
            {passwordsMatch ? "✓ Passwords match" : "Passwords do not match yet"}
          </p>
        )}

        <AuthError message={error} />

        <SubmitButton loading={submitting} loadingText="Creating account...">
          Create Account
        </SubmitButton>
      </form>

      <SocialButtons onError={setError} />

      <p className="mt-4 text-center text-sm text-text-muted lg:[@media(max-height:760px)]:mt-3">
        Already have an account?{" "}
        <Link
          to="/login"
          state={location.state}
          className="ml-1 font-bold text-primary hover:underline"
        >
          Login
        </Link>
      </p>
    </AuthLayout>
  );
}