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
  });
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
      // Set before register so the redirect already knows this is a new signup.
      markNewSignup(); // pending: we don't know the new user's id yet
      const newUser = await register(form);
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
      <AuthError message={error} />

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

        <div className="grid gap-3 sm:grid-cols-2">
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
            autoComplete="new-password"
            required
          />
        </div>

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