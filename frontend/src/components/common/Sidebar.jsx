import { useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Database,
  FileText,
  Handshake,
  LayoutGrid,
  Package,
  Settings2,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
  WalletCards,
  User,
  X,
} from "lucide-react";
import LogoutButton from "./LogoutButton";
import UserAvatar from "./UserAvatar";

const sharedMenu = (base) => [
  { label: "Dashboard", path: `${base}/dashboard`, icon: LayoutGrid },
  { label: "Browse Products", path: `${base}/browse`, icon: Package },
  { label: "My Groups", path: `${base}/groups`, icon: Users },
  { label: "Contributions", path: `${base}/contributions`, icon: WalletCards },
  { label: "Orders", path: `${base}/orders`, icon: FileText },
  { label: "Deliveries", path: `${base}/deliveries`, icon: Truck },
  { label: "Withdrawals", path: `${base}/withdrawals`, icon: Wallet },
];

const menus = {
  admin: [
    { label: "Dashboard", path: "/admin/dashboard", icon: LayoutGrid },
    { label: "Users", path: "/admin/users", icon: Users },
    { label: "Products", path: "/admin/products", icon: Package },
    { label: "Purchasing Groups", path: "/admin/groups", icon: ShoppingCart },
    { label: "Contributions", path: "/admin/contributions", icon: WalletCards },
    { label: "Orders", path: "/admin/orders", icon: FileText },
    { label: "Deliveries", path: "/admin/deliveries", icon: Truck },
    { label: "Withdrawals", path: "/admin/withdrawals", icon: Wallet },
    { label: "Reconciliation", path: "/admin/reconciliation", icon: Handshake },
    { label: "Group Settings", path: "/admin/group-settings", icon: Settings2 },
    { label: "Data Management", path: "/admin/data-management", icon: Database },
  ],
  group_leader: sharedMenu("/group-leader"),
  member: sharedMenu("/member"),
};

// Pages that should keep their parent menu item highlighted.
// Product pages live under /products/:id, group pages under /groups/:id,
// and the admin review pages belong to Purchasing Groups.
const childRoutePrefixes = {
  "Browse Products": (path) => [`${path.replace(/\/browse$/, "")}/products/`],
  "My Groups": (path) => [`${path}/`],
  "Purchasing Groups": (path) => [`${path}/`, "/admin/reviews"],
};

const curve = (corner) => ({
  background: `radial-gradient(circle at ${corner}, transparent 19.5px, var(--color-page) 20px)`,
});

function SidebarContent({ user, displayRole, navigation, onClose, mobile }) {
  const location = useLocation();
  const initial = user?.full_name?.trim()?.charAt(0)?.toUpperCase() || "U";

  return (
    <div className="flex h-full flex-col bg-sidebar text-white">
      {/* Brand */}
      <div className="relative flex shrink-0 flex-col items-center px-4 pt-7 pb-3 [@media(max-height:800px)]:pt-4 [@media(max-height:800px)]:pb-0">
        {mobile && (
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 rounded-lg p-2 text-white/70 hover:bg-white/10"
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        )}

        <div className="flex h-28 w-28 items-center justify-center rounded-full bg-cream shadow-md [@media(max-height:800px)]:h-20 [@media(max-height:800px)]:w-20">
          <img
            src="/logo.png"
            alt=""
            className="w-3/4 object-contain mix-blend-multiply"
          />
        </div>

        <p className="mt-3 text-2xl font-extrabold tracking-tight [@media(max-height:800px)]:mt-2 [@media(max-height:800px)]:text-xl">
          EasyBuy4Me
        </p>
      </div>

      {/* Navigation */}
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto overflow-x-hidden py-5 pl-3 [scrollbar-width:none]">
        {navigation.map(({ label, path, icon: Icon }) => {
          const getPrefixes = childRoutePrefixes[label];
          const isChildRoute = Boolean(
            getPrefixes &&
              getPrefixes(path).some((prefix) =>
                location.pathname.startsWith(prefix)
              )
          );

          return (
            <NavLink
              key={path}
              to={path}
              end
              onClick={mobile ? onClose : undefined}
              className={({ isActive }) => {
                const active = isActive || isChildRoute;

                return `relative flex h-12 items-center gap-4 px-4 text-sm transition-colors [@media(max-height:800px)]:h-10 ${
                  mobile ? "mr-3 rounded-xl" : "rounded-l-2xl"
                } ${
                  active
                    ? `font-bold text-primary ${
                        mobile
                          ? "bg-cream"
                          : "bg-gradient-to-r from-cream from-75% to-page"
                      }`
                    : "font-medium text-white/75 hover:bg-white/10 hover:text-white"
                }`;
              }}
            >
              {({ isActive }) => {
                const active = isActive || isChildRoute;

                return (
                  <>
                    {active && !mobile && (
                      <>
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -top-5 right-0 h-5 w-5"
                          style={curve("0 0")}
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -bottom-5 right-0 h-5 w-5"
                          style={curve("0 100%")}
                        />
                      </>
                    )}

                    <Icon size={21} className="shrink-0" />
                    <span className="truncate">{label}</span>
                  </>
                );
              }}
            </NavLink>
          );
        })}
      </nav>

      {/* Account */}
      <div className="shrink-0 pl-3">
        <NavLink
          to="/account"
          onClick={mobile ? onClose : undefined}
          className={({ isActive }) =>
            `flex h-11 items-center gap-4 px-4 text-sm transition-colors ${
              mobile ? "mr-3 rounded-xl" : "rounded-l-2xl"
            } ${
              isActive
                ? "bg-cream font-bold text-primary"
                : "font-medium text-white/75 hover:bg-white/10 hover:text-white"
            }`
          }
        >
          <User size={21} className="shrink-0" />
          <span className="truncate">My Account</span>
        </NavLink>
      </div>

      {/* User and logout */}
      <div className="m-3 flex shrink-0 items-center gap-3 rounded-2xl bg-black/20 p-3">
        <UserAvatar user={user} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#a30608] font-bold">
          {initial}
        </UserAvatar>

        <div className="min-w-0 flex-1" title={user?.email}>
          <p className="truncate text-sm font-bold">
            {user?.full_name || "User"}
          </p>

          <p className="truncate text-xs capitalize text-white/60">
            {displayRole}
          </p>
        </div>

        <LogoutButton
          onOpen={onClose}
          labelClassName="sr-only"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 transition hover:bg-cream hover:text-primary"
        />
      </div>
    </div>
  );
}

export default function Sidebar({ user, open, onClose }) {
  const rawRole = String(user?.role || "member")
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  const role = ["super_admin", "administrator", "admin"].includes(rawRole)
    ? "admin"
    : rawRole;

  const displayRole = rawRole.replaceAll("_", " ");
  const navigation = menus[role] || menus.member;
  const contentProps = { user, displayRole, navigation, onClose };

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    const handleKey = (e) => e.key === "Escape" && onClose();

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKey);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKey);
    };
  }, [open, onClose]);

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        <SidebarContent {...contentProps} />
      </aside>

      {/* Mobile Sidebar */}
      <div
        className={`fixed inset-0 z-50 transition-[visibility] duration-300 lg:hidden ${
          open ? "visible" : "invisible"
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation overlay"
          className={`absolute inset-0 bg-black/50 transition-opacity duration-300 ${
            open ? "opacity-100" : "opacity-0"
          }`}
        />

        <aside
          className={`absolute inset-y-0 left-0 w-[min(280px,85vw)] shadow-xl transition-transform duration-300 ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <SidebarContent {...contentProps} mobile />
        </aside>
      </div>
    </>
  );
}