import { Link } from "react-router-dom";
import AuthLayout from "../../components/auth/AuthLayout";

export default function ForgotPassword() {
  return (
    <AuthLayout
      title="Forgot Password?"
      subtitle="Online password reset is not available yet"
      showTabs={false}
    >
      <p className="rounded-xl bg-[#f3e8e1] p-4 text-sm">
        Please contact your EasyBuy4Me administrator for help accessing your
        account.
      </p>

      <Link
        to="/login"
        className="mt-4 flex h-12 items-center justify-center rounded-xl bg-primary-dark font-bold text-white hover:bg-sidebar"
      >
        Back to Login
      </Link>
    </AuthLayout>
  );
}