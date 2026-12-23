import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  Users,
  ShieldCheck,
  Power,
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
  Eye,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import userService from "../../services/userService";
import Table from "../../components/ui/Table";
import Dropdown from "../../components/ui/Dropdown";
import Modal from "../../components/ui/Modal";
import UserAvatar from "../../components/common/UserAvatar";
import { getPasswordErrors } from "../../utils/passwordPolicy";
import PasswordChecklist from "../../components/auth/PasswordChecklist";

const PAGE_SIZE = 8;

// Supports common response structures returned by list endpoints.
function extractUsers(response) {
  const payload = response?.data ?? response;

  if (Array.isArray(payload)) return payload;

  if (!payload || typeof payload !== "object") return [];

  for (const key of ["users", "items", "rows", "results"]) {
    if (Array.isArray(payload[key])) return payload[key];
  }

  if (payload.data && payload.data !== payload) {
    return extractUsers(payload.data);
  }

  return [];
}

const roleOptions = [
  { value: "member", label: "Member" },
  { value: "group_leader", label: "Group Leader" },
  { value: "delivery_agent", label: "Delivery Agent" },
  { value: "admin", label: "Admin" },
];

const statusTabs = [
  { value: "all", label: "All users" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
];

const emptyNewUser = {
  full_name: "",
  email: "",
  phone: "",
  password: "",
  role: "member",
};

const isActive = (user) => String(user.status).toLowerCase() === "active";

function formatText(value) {
  return String(value || "unknown")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function getInitials(name) {
  return (
    String(name || "?")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "?"
  );
}

const formatJoined = (value) => {
  const date = value ? new Date(value) : null;

  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "Not available";
};

// Read-only view of one person, opened from the table's View button.
function UserDetails({ user }) {
  const rows = [
    ["Email", user.email],
    ["Phone", user.phone || "Not provided"],
    ["Role", formatText(user.role)],
    ["Email verified", user.email_verified_at ? "Yes" : "No"],
    ["Joined", formatJoined(user.createdAt || user.created_at)],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col items-center gap-3 text-center">
        <UserAvatar
          user={user}
          alt={`${user.full_name || "User"} profile picture`}
          className="flex h-32 w-32 items-center justify-center rounded-full bg-blush text-3xl font-extrabold text-primary"
        >
          {getInitials(user.full_name)}
        </UserAvatar>
        <p className="break-words text-lg font-extrabold text-text">
          {user.full_name || "Unnamed user"}
        </p>
        <StatusBadge status={user.status} />
      </div>

      <dl className="divide-y divide-line rounded-xl border border-line bg-white">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 px-4 py-3 text-sm">
            <dt className="shrink-0 text-text-muted">{label}</dt>
            <dd className="min-w-0 break-all text-right font-semibold text-text">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function StatusBadge({ status }) {
  const active = String(status).toLowerCase() === "active";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
        active ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          active ? "bg-green-500" : "bg-red-500"
        }`}
      />
      {formatText(status)}
    </span>
  );
}

// Same stat card as the admin dashboard: cream with a clear border, solid
// burgundy icon chip and faded watermark icon. Fills burgundy on hover.
function StatCard({ label, value, description, icon: Icon }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-primary-dark/15 bg-cream p-5 shadow-md transition duration-200 hover:-translate-y-0.5 hover:border-primary-dark hover:bg-primary-dark hover:shadow-lg hover:shadow-primary-dark/25">
      <Icon
        aria-hidden="true"
        strokeWidth={2.2}
        className="pointer-events-none absolute -bottom-5 -right-3 h-24 w-24 text-primary opacity-[0.07] transition duration-200 group-hover:text-white group-hover:opacity-10"
      />

      <div className="relative flex items-start justify-between gap-3">
        <h3 className="text-base font-bold text-text transition-colors duration-200 group-hover:text-white">
          {label}
        </h3>

        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-dark text-white shadow-sm transition-colors duration-200 group-hover:bg-white group-hover:text-primary-dark">
          <Icon size={22} />
        </span>
      </div>

      <div className="relative mt-3">
        <p className="text-3xl font-extrabold leading-none text-text transition-colors duration-200 group-hover:text-white">
          {value}
        </p>
        <p className="mt-2 text-sm text-text-muted transition-colors duration-200 group-hover:text-white/75">
          {description}
        </p>
      </div>
    </div>
  );
}

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingUser, setUpdatingUser] = useState(null);
  const [viewingId, setViewingId] = useState(null);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newUser, setNewUser] = useState(emptyNewUser);
  const [showPassword, setShowPassword] = useState(false);

  const isSuperAdmin =
    String(currentUser?.role || "")
      .toLowerCase()
      .replace(/[\s-]+/g, "_") === "super_admin";

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await userService.getUsers();
      setUsers(extractUsers(response));
    } catch (err) {
      console.error("Failed to load users:", err);
      setError(
        err.response?.data?.message || "Unable to load users. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();

    return users.filter((user) => {
      const matchesSearch = [user.full_name, user.email, user.phone].some(
        (value) => String(value || "").toLowerCase().includes(searchTerm)
      );

      const matchesRole =
        roleFilter === "all" || String(user.role).toLowerCase() === roleFilter;

      const matchesStatus =
        statusFilter === "all" ||
        String(user.status).toLowerCase() === statusFilter;

      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  const counts = useMemo(
    () => ({
      all: users.length,
      active: users.filter(isActive).length,
      suspended: users.filter(
        (user) => String(user.status).toLowerCase() === "suspended"
      ).length,
    }),
    [users]
  );

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const pagedUsers = filteredUsers.slice(pageStart, pageStart + PAGE_SIZE);

  // Looked up by id so the details stay in step with role and status changes.
  const viewing = users.find((user) => user.id === viewingId);

  const handleRoleChange = async (userId, role) => {
    const previousUsers = users;

    try {
      setUpdatingUser(userId);

      setUsers((current) =>
        current.map((user) => (user.id === userId ? { ...user, role } : user))
      );

      await userService.updateUserRole(userId, role);

      showToast("User role updated successfully!", "success");
    } catch (err) {
      setUsers(previousUsers);
      showToast(
        err.response?.data?.message || "Unable to update user role.",
        "error"
      );
    } finally {
      setUpdatingUser(null);
    }
  };

  const handleStatusChange = async (user) => {
    const newStatus = isActive(user) ? "suspended" : "active";
    const previousUsers = users;

    try {
      setUpdatingUser(user.id);

      setUsers((current) =>
        current.map((item) =>
          item.id === user.id ? { ...item, status: newStatus } : item
        )
      );

      await userService.updateUserStatus(user.id, newStatus);

      showToast(
        newStatus === "active"
          ? "User account activated successfully!"
          : "User account suspended successfully!",
        "success"
      );
    } catch (err) {
      setUsers(previousUsers);
      showToast(
        err.response?.data?.message || "Unable to update account status.",
        "error"
      );
    } finally {
      setUpdatingUser(null);
    }
  };

  const handleCreateUser = async (event) => {
    event.preventDefault();

    const [problem] = getPasswordErrors(newUser.password);
    if (problem) return showToast(problem, "error");

    try {
      setCreating(true);

      await userService.createUser({
        ...newUser,
        phone: newUser.phone.trim() || undefined,
      });

      showToast("User created successfully!", "success");

      setNewUser(emptyNewUser);
      setShowCreateForm(false);

      await loadUsers();
    } catch (err) {
      showToast(
        err.response?.data?.message || "Unable to create user.",
        "error"
      );
    } finally {
      setCreating(false);
    }
  };

  const columns = [
    {
      key: "user",
      label: "User",
      render: (user) => (
        <div className="flex items-center gap-3 text-left">
          <UserAvatar
            user={user}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blush text-xs font-extrabold text-primary transition-colors group-hover/row:bg-white/20 group-hover/row:text-white"
          >
            {getInitials(user.full_name)}
          </UserAvatar>
          <div className="min-w-0">
            <p className="truncate font-bold">
              {user.full_name || "Unnamed user"}
            </p>
            <p className="truncate text-xs text-text-muted transition-colors group-hover/row:text-white/75">
              {user.email}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "phone",
      label: "Phone",
      render: (user) => user.phone || "Not provided",
    },
    {
      key: "role",
      label: "Role",
      render: (user) =>
        user.role === "super_admin" ? (
          <span className="text-xs font-bold text-primary-dark group-hover/row:text-white">
            Super Admin
          </span>
        ) : (
          <select
            value={user.role || "member"}
            disabled={updatingUser === user.id}
            onChange={(event) => handleRoleChange(user.id, event.target.value)}
            className="max-w-44 cursor-pointer rounded-lg border border-line bg-white px-2.5 py-2 text-xs font-semibold text-text outline-none focus:border-primary disabled:opacity-60"
          >
            {roleOptions.map((role) => (
              <option key={role.value} value={role.value}>
                {role.label}
              </option>
            ))}
          </select>
        ),
    },
    {
      key: "status",
      label: "Status",
      render: (user) => <StatusBadge status={user.status} />,
    },
    {
      key: "actions",
      label: "Action",
      headerClassName: "text-right",
      cellClassName: "text-right",
      render: (user) => (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setViewingId(user.id)}
            aria-label={`View ${user.full_name || "user"}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-xs font-bold text-primary-dark transition hover:bg-blush"
          >
            <Eye size={15} />
            View
          </button>
          <Dropdown
            items={[
              {
                label: isActive(user) ? "Suspend account" : "Activate account",
                icon: <Power size={16} />,
                danger: isActive(user),
                disabled: updatingUser === user.id,
                onClick: () => handleStatusChange(user),
              },
            ]}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-text sm:text-3xl">
            User Management
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            {counts.all} {counts.all === 1 ? "user" : "users"} found
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => setShowCreateForm(true)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
          >
            <Plus size={17} />
            Create User
          </button>
        </div>
      </div>

      {showCreateForm && (
        <div className="rounded-2xl border border-line bg-cream p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-text">
                Create New User
              </h2>
              <p className="mt-1 text-sm text-text-muted">
                Add a new user to EasyBuy4Me.
              </p>
            </div>

            <button
              type="button"
              aria-label="Close form"
              onClick={() => setShowCreateForm(false)}
              className="rounded-lg p-2 text-text-muted transition hover:bg-blush hover:text-primary"
            >
              <X size={20} />
            </button>
          </div>

          <form onSubmit={handleCreateUser} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-semibold text-text">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={newUser.full_name}
                  onChange={(event) =>
                    setNewUser({ ...newUser, full_name: event.target.value })
                  }
                  placeholder="Enter full name"
                  className="w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-text">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={newUser.email}
                  onChange={(event) =>
                    setNewUser({ ...newUser, email: event.target.value })
                  }
                  placeholder="Enter email address"
                  className="w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-text">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={newUser.phone}
                  onChange={(event) =>
                    setNewUser({ ...newUser, phone: event.target.value })
                  }
                  placeholder="Enter phone number"
                  className="w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-text">
                  Temporary Password
                </label>
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={newUser.password}
                  onChange={(event) =>
                    setNewUser({ ...newUser, password: event.target.value })
                  }
                  placeholder="Minimum 12 characters"
                  className="w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="my-2 text-xs font-bold text-primary"
                >
                  {showPassword ? "Hide password" : "Show password"}
                </button>
                <PasswordChecklist password={newUser.password} />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-text">
                  Account Role
                </label>
                <select
                  value={newUser.role}
                  onChange={(event) =>
                    setNewUser({ ...newUser, role: event.target.value })
                  }
                  className="w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                >
                  <option value="member">Member</option>
                  <option value="group_leader">Group Leader</option>
                  <option value="delivery_agent">Delivery Agent</option>
                  {isSuperAdmin && <option value="admin">Admin</option>}
                </select>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="rounded-xl border border-line px-5 py-3 text-sm font-semibold text-text transition hover:bg-white"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-6 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {creating ? "Creating..." : "Create User"}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          label="Total Users"
          value={loading ? "..." : counts.all}
          description="Registered users"
          icon={Users}
        />
        <StatCard
          label="Active Users"
          value={loading ? "..." : counts.active}
          description="Currently active accounts"
          icon={ShieldCheck}
        />
      </div>

      <section className="space-y-5 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6">
        {/* Status tabs */}
        <div className="flex gap-6 overflow-x-auto border-b border-line">
          {statusTabs.map((tab) => {
            const selected = statusFilter === tab.value;

            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.value);
                  setPage(1);
                }}
                className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-semibold transition-colors ${
                  selected
                    ? "border-primary-dark text-primary-dark"
                    : "border-transparent text-text-muted hover:text-primary"
                }`}
              >
                {tab.label}
                <span className="ml-1.5 text-xs opacity-70">
                  {counts[tab.value]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search and role filter */}
        <div className="grid gap-3 md:grid-cols-[1fr_220px]">
          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search name, email or phone..."
              className="w-full rounded-xl border border-line bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-primary"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(event) => {
              setRoleFilter(event.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-line bg-white px-3 py-3 text-sm outline-none focus:border-primary"
          >
            <option value="all">All roles</option>
            {roleOptions.map((role) => (
              <option key={role.value} value={role.value}>
                {role.label}
              </option>
            ))}
            <option value="super_admin">Super Admin</option>
          </select>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
            {error}
            <button
              type="button"
              onClick={loadUsers}
              className="ml-2 font-bold underline"
            >
              Try again
            </button>
          </div>
        )}

        {!error && (
          <Table
            columns={columns}
            data={pagedUsers}
            loading={loading}
            emptyMessage="No users found."
          />
        )}

        {/* Pagination */}
        {!loading && !error && filteredUsers.length > 0 && (
          <div className="flex flex-col gap-3 text-sm text-text-muted sm:flex-row sm:items-center sm:justify-between">
            <p>
              Showing {pageStart + 1}-
              {Math.min(pageStart + PAGE_SIZE, filteredUsers.length)} of{" "}
              {filteredUsers.length}
            </p>

            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={currentPage === 1}
                  onClick={() => setPage(currentPage - 1)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-blush hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  <ChevronLeft size={18} />
                </button>

                {Array.from({ length: totalPages }, (_, index) => index + 1).map(
                  (number) => (
                    <button
                      key={number}
                      type="button"
                      onClick={() => setPage(number)}
                      className={`h-9 min-w-9 rounded-lg px-2 text-sm font-semibold transition ${
                        number === currentPage
                          ? "bg-primary-dark text-white"
                          : "hover:bg-blush hover:text-primary"
                      }`}
                    >
                      {number}
                    </button>
                  )
                )}

                <button
                  type="button"
                  aria-label="Next page"
                  disabled={currentPage === totalPages}
                  onClick={() => setPage(currentPage + 1)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-blush hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <Modal
        isOpen={Boolean(viewing)}
        onClose={() => setViewingId(null)}
        title="User details"
        size="sm"
      >
        {viewing && <UserDetails user={viewing} />}
      </Modal>
    </div>
  );
}