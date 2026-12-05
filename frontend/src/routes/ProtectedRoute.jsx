import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Skeleton, { StatCardSkeleton } from "../components/ui/Skeleton";

const normalizeRole = (value) => {
  const role = String(value || "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  return ["super_admin", "administrator"].includes(role) ? "admin" : role;
};

const PageLoader = () => (
  <div className="min-h-dvh bg-page lg:pl-64">
    <div className="fixed inset-y-0 left-0 hidden w-64 bg-sidebar lg:block" />
    <div className="h-20" />
    <div className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6 lg:px-9">
      <Skeleton className="h-10 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <StatCardSkeleton key={i} />
        ))}
      </div>
    </div>
  </div>
);

export default function ProtectedRoute({ allowedRoles }) {
  const { user, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader />;

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (
    allowedRoles?.length &&
    !allowedRoles.map(normalizeRole).includes(normalizeRole(user?.role))
  ) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}