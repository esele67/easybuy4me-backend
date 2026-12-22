// Same shell as MemberLayout, with the Group Leader's five destinations.
import { useEffect, useLayoutEffect } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Bell, LayoutDashboard, Menu, Package, Search, Users, Wallet } from "lucide-react";

import { useAuth } from "../context/AuthContext";
import { ConnectionBanner } from "../components/member/PwaBanners.jsx";
import useMemberNotifications from "../hooks/useMemberNotifications.js";
import { applyTheme, clearTheme, readTheme } from "../hooks/useTheme.js";
import { rememberRole } from "../hooks/useAuthTheme.js";

export default function GroupLeaderLayout() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { unread } = useMemberNotifications({ poll: true });

  // A leader account stays in this area; a member who leads a group uses the
  // member pages for their own shopping, payments and orders.
  const isLeaderRole = user?.role === "group_leader";
  const own = isLeaderRole ? "/group-leader" : "/member";

  const items = [
    ["Dashboard", "/group-leader/dashboard", LayoutDashboard],
    ["Browse Products", "/group-leader/browse", Search],
    ["My Groups", "/group-leader/groups", Users],
    ["My Contributions", `${own}/contributions`, Wallet],
    ["My Orders", `${own}/orders`, Package],
  ];

  useLayoutEffect(() => {
    applyTheme(readTheme());
    rememberRole({ role: "member" });
    return clearTheme;
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-dvh overflow-x-clip bg-page">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-sidebar p-4 text-white lg:flex">
        <p className="px-3 py-3 text-lg font-extrabold">EasyBuy4Me</p>
        <p className="px-3 pb-4 text-xs text-white/60">Group Leader</p>
        <nav className="space-y-1">
          {items.map(([label, to, Icon]) => (
            <NavLink
              key={label}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition ${
                  isActive ? "bg-[#fff]/15" : "text-white/70 hover:bg-[#fff]/10"
                }`
              }
            >
              <Icon size={19} />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-page px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-6 lg:px-9">
          <p className="text-base font-extrabold text-text lg:invisible">EasyBuy4Me</p>
          <div className="flex gap-2">
            <Link
              to={`${own}/notifications`}
              aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
              className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white text-text"
            >
              <Bell size={19} />
              {unread > 0 && (
                <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-primary" />
              )}
            </Link>
            <Link
              to={`${own}/more`}
              aria-label="Account and more"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-text"
            >
              <Menu size={19} />
            </Link>
          </div>
        </header>
        <ConnectionBanner />

        <main className="mx-auto w-full max-w-3xl min-w-0 flex-1 px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 md:max-w-4xl lg:max-w-[1200px] lg:px-9 lg:pb-10 lg:pt-2">
          <Outlet context={{ unread }} />
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {items.map(([label, to, Icon]) => (
          <NavLink
            key={label}
            to={to}
            className={({ isActive }) =>
              `flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-center text-[10px] font-semibold leading-tight ${
                isActive ? "text-primary" : "text-text-muted"
              }`
            }
          >
            <Icon size={20} />
            {label.replace("My ", "").replace(" Products", "")}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
