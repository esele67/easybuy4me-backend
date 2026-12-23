import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
  useLocation,
  useParams,
} from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { CelebrationProvider } from "./context/CelebrationContext";
import { PwaProvider } from "./context/PwaContext";

import ProtectedRoute from "./routes/ProtectedRoute";
import PublicRoute from "./routes/PublicRoute";

import DashboardLayout from "./layouts/DashboardLayout";
import MemberLayout from "./layouts/MemberLayout";
import GroupLeaderLayout from "./layouts/GroupLeaderLayout";
import { LoadingSpinner } from "./components/common";

import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import AccountSecurity from "./pages/shared/AccountSecurity";
import MyProfile from "./pages/shared/MyProfile";
import BankDetails from "./pages/shared/BankDetails";
import Onboarding from "./pages/onboarding/Onboarding";
import { isNewSignup } from "./utils/onboarding";

import AdminDashboard from "./pages/admin/Dashboard";
import Users from "./pages/admin/Users";
import Products from "./pages/admin/Products";
import PurchasingGroups from "./pages/admin/PurchasingGroups";
import Contributions from "./pages/admin/Contributions";
import Orders from "./pages/admin/Orders";
import Deliveries from "./pages/admin/Deliveries";
import Withdrawals from "./pages/admin/Withdrawals";
import Reconciliation from "./pages/admin/Reconciliation";
import GroupSettings from "./pages/admin/GroupSettings";
import DataManagement from "./pages/admin/DataManagement";

import GroupLeaderDashboard from "./pages/group-leader/Dashboard";
import LeaderBrowseProducts from "./pages/group-leader/BrowseProducts";
import CreateGroup from "./pages/group-leader/CreateGroup";
import LeaderMyGroups from "./pages/group-leader/MyGroups";
import LeaderGroupDetails from "./pages/group-leader/GroupDetails";

// Member app pages.
import MemberDashboard from "./pages/member/Dashboard";
import BrowseProducts from "./pages/member/BrowseProducts";
import ProductDetails from "./pages/member/ProductDetails";
import MyGroups from "./pages/member/MyGroups";
import MemberContributions from "./pages/member/Contributions";
import MyOrders from "./pages/member/Orders";
import MyDeliveries from "./pages/member/Deliveries";
import MyWithdrawals from "./pages/member/Withdrawals";
import MemberNotifications from "./pages/member/Notifications";
import MemberMore from "./pages/member/More";
import MemberGroupDetails from "./pages/member/MemberGroupDetails";
import MemberProfile from "./pages/member/MemberProfile";
import MemberBank from "./pages/member/MemberBank";
import MemberSecurity from "./pages/member/MemberSecurity";
import GroupDetails from "./pages/shared/GroupDetails";

const ROLE_HOME = {
  admin: "/admin/dashboard",
  administrator: "/admin/dashboard",
  super_admin: "/admin/dashboard",
  group_leader: "/group-leader/dashboard",
  member: "/member/dashboard",
};

const normalizeRole = (user) =>
  String(user?.role || "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

// Wraps every logged-in page. Whichever page a brand-new signup lands on,
// they are sent to the onboarding screens first. Once onboarding is finished
// or skipped the marker is cleared and this lets everything through.
function OnboardingGate() {
  const { user, loading, isAuthenticated } = useAuth();

  if (loading) return <LoadingSpinner fullScreen />;

  if (isAuthenticated && isNewSignup(user)) {
    return <Navigate to="/onboarding" replace />;
  }

  return <Outlet />;
}

// The account pages are shared by every role. Members and group leaders get
// their app layouts; admins keep the existing dashboard layout.
function AccountLayout() {
  const { user } = useAuth();

  const role = normalizeRole(user);

  if (role === "member") return <MemberLayout />;
  if (role === "group_leader") return <GroupLeaderLayout />;
  return <DashboardLayout />;
}

// Members and group leaders see the redesigned account pages.
function ByRole({ member: MemberPage, other: OtherPage }) {
  const { user } = useAuth();

  return ["member", "group_leader"].includes(normalizeRole(user)) ? (
    <MemberPage />
  ) : (
    <OtherPage />
  );
}

// Member pages link to "/member/...". For a group leader account those links
// open the same page inside the Group Leader layout, keeping any query string
// (a Paystack return carries its reference there).
function MemberArea() {
  const { user } = useAuth();
  const { pathname, search, hash } = useLocation();

  if (normalizeRole(user) !== "group_leader") return <Outlet />;

  const to = pathname.replace(/^\/member/, "/group-leader");
  return <Navigate to={`${to}${search}${hash}`} replace />;
}

// Passes the group id to the member group page and resets it between groups.
function MemberGroupRoute() {
  const { id } = useParams();
  return <MemberGroupDetails key={id} id={id} />;
}

function DashboardRedirect() {
  const { user, loading, isAuthenticated, logout } = useAuth();

  if (loading) return <LoadingSpinner fullScreen />;

  if (!isAuthenticated) return <Navigate to="/login" replace />;

  const role = normalizeRole(user);

  if (ROLE_HOME[role]) return <Navigate to={ROLE_HOME[role]} replace />;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-page p-6 text-center">
      <h1 className="text-xl font-extrabold text-text">
        No dashboard available
      </h1>
      <p className="max-w-sm text-sm text-text-muted">
        There is no dashboard for your account role yet.
      </p>
      {logout && (
        <button
          type="button"
          onClick={() => logout()}
          className="rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white"
        >
          Sign out
        </button>
      )}
    </div>
  );
}

function AppRoutes() {
  return (
    <Routes>
      {/* Public routes */}
      <Route element={<PublicRoute />}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
      </Route>

      {/* Outside PublicRoute so the emailed link also works for someone who is
          already signed in on this browser */}
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* Onboarding (shown once after signup, outside the gate) */}
      <Route
        element={
          <ProtectedRoute
            allowedRoles={[
              "member",
              "group_leader",
              "admin",
              "administrator",
              "super_admin",
            ]}
          />
        }
      >
        <Route path="/onboarding" element={<Onboarding />} />
      </Route>

      {/* Everything below first checks whether onboarding must be shown */}
      <Route element={<OnboardingGate />}>
        {/* Redirect users to their respective dashboards */}
        <Route path="/dashboard" element={<DashboardRedirect />} />

        {/* Account pages: every signed-in role */}
        <Route element={<ProtectedRoute />}>
          <Route element={<AccountLayout />}>
            <Route path="/account" element={<Navigate to="/account/profile" replace />} />
            <Route
              path="/account/profile"
              element={<ByRole member={MemberProfile} other={MyProfile} />}
            />
            <Route
              path="/account/bank"
              element={<ByRole member={MemberBank} other={BankDetails} />}
            />
            <Route
              path="/account/security"
              element={<ByRole member={MemberSecurity} other={AccountSecurity} />}
            />
          </Route>
        </Route>

        {/* Admin routes */}
        <Route
          element={
            <ProtectedRoute
              allowedRoles={["admin", "administrator", "super_admin"]}
            />
          }
        >
          <Route path="/admin" element={<DashboardLayout />}>
            <Route path="dashboard" element={<AdminDashboard />} />
            <Route path="users" element={<Users />} />
            <Route path="products" element={<Products />} />
            <Route path="groups" element={<PurchasingGroups />} />
            <Route path="groups/:id" element={<GroupDetails />} />
            <Route path="contributions" element={<Contributions />} />
            <Route path="orders" element={<Orders />} />
            <Route path="deliveries" element={<Deliveries />} />
            <Route path="withdrawals" element={<Withdrawals />} />
            <Route path="reconciliation" element={<Reconciliation />} />
            <Route path="group-settings" element={<GroupSettings />} />
            <Route path="data-management" element={<DataManagement />} />
          </Route>
        </Route>

        {/* Group Leader routes. Members who lead a group can use them too:
            the backend decides what they may see from the group's leader_id. */}
        <Route element={<ProtectedRoute allowedRoles={["group_leader", "member"]} />}>
          <Route path="/group-leader" element={<GroupLeaderLayout />}>
            <Route path="dashboard" element={<GroupLeaderDashboard />} />
            <Route path="browse" element={<LeaderBrowseProducts />} />
            <Route path="create" element={<CreateGroup />} />
            <Route path="products/:id" element={<ProductDetails />} />
            <Route path="groups" element={<LeaderMyGroups />} />
            <Route path="groups/:id" element={<LeaderGroupDetails />} />
            <Route path="contributions" element={<MemberContributions />} />
            <Route path="orders" element={<MyOrders />} />
            <Route path="deliveries" element={<MyDeliveries />} />
            <Route path="withdrawals" element={<MyWithdrawals />} />
            <Route path="notifications" element={<MemberNotifications />} />
            <Route path="more" element={<MemberMore />} />
          </Route>
        </Route>

        {/* Member routes */}
        <Route element={<ProtectedRoute allowedRoles={["member", "group_leader"]} />}>
          <Route element={<MemberArea />}>
            <Route path="/member" element={<MemberLayout />}>
              <Route path="dashboard" element={<MemberDashboard />} />
              <Route path="browse" element={<BrowseProducts />} />
              <Route path="products/:id" element={<ProductDetails />} />
              <Route path="groups" element={<MyGroups />} />
              <Route path="groups/:id" element={<MemberGroupRoute />} />
              <Route path="contributions" element={<MemberContributions />} />
              <Route path="orders" element={<MyOrders />} />
              <Route path="deliveries" element={<MyDeliveries />} />
              <Route path="withdrawals" element={<MyWithdrawals />} />
              <Route path="notifications" element={<MemberNotifications />} />
              <Route path="more" element={<MemberMore />} />
            </Route>
          </Route>
        </Route>
      </Route>

      {/* Default routes */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <PwaProvider>
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <CelebrationProvider>
              <AppRoutes />
            </CelebrationProvider>
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </PwaProvider>
  );
}