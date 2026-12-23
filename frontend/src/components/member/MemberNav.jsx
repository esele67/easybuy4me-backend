import { Link, useLocation } from "react-router-dom";
import { User } from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import LogoutButton from "../common/LogoutButton";
import UserAvatar from "../common/UserAvatar";
import {
  MEMBER_TABS,
  SIDEBAR_SECONDARY,
  matchesPath,
} from "./memberNav";

// Native tab bar pattern (iOS HIG / Material 3):
// - 5 destinations, icon + label always visible
// - 24px icons, ~50px bar plus the safe area
// - active = filled icon + brand colour; inactive = outline + neutral grey
// - translucent bar with a hairline top border, no pill or heavy shadow
// `tabs` lets the Group Leader reuse the same bar with its own destinations.
export function BottomNav({ unread = 0, tabs = MEMBER_TABS }) {
  const { pathname } = useLocation();

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
    >
      <ul className="mx-auto grid h-[52px] max-w-xl grid-cols-5">
        {tabs.map((tab) => {
          const active = matchesPath(pathname, tab.match);
          const Icon = tab.icon;

          return (
            <li key={tab.key}>
              <Link
                to={tab.to}
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  // Tapping the tab you are already on scrolls back to the top.
                  if (pathname === tab.to) {
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }
                }}
                className={`flex h-full select-none flex-col items-center justify-center gap-[3px] transition-opacity outline-none focus-visible:bg-black/5 [-webkit-tap-highlight-color:transparent] active:opacity-50 ${
                  active ? "text-primary-dark" : "text-gray-400"
                }`}
              >
                <span className="relative">
                  <Icon
                    size={24}
                    strokeWidth={active ? 2.1 : 1.7}
                    fill={active ? "currentColor" : "none"}
                    fillOpacity={active ? 0.2 : 0}
                  />
                  {tab.key === "me" && unread > 0 && (
                    <span
                      aria-label={`${unread} unread notifications`}
                      className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white"
                    >
                      {unread > 9 ? "9+" : unread}
                    </span>
                  )}
                </span>
                <span
                  className={`text-[10px] leading-none ${
                    active ? "font-bold" : "font-medium"
                  }`}
                >
                  {tab.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function SideLink({ to, icon: Icon, label, active, badge = 0 }) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={`flex h-11 items-center gap-3 rounded-xl px-4 text-sm transition-colors ${
        active
          ? "bg-cream font-bold text-primary"
          : "font-medium text-white/75 hover:bg-white/10 hover:text-white"
      }`}
    >
      <Icon size={20} className="shrink-0" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {badge > 0 && (
        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-extrabold text-primary-dark">
          {badge > 9 ? "9+" : badge}
        </span>
      )}
    </Link>
  );
}

export function MemberSidebar({
  unread = 0,
  tabs = MEMBER_TABS,
  secondary = SIDEBAR_SECONDARY,
  roleLabel = "Member",
}) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const initial = user?.full_name?.trim()?.charAt(0)?.toUpperCase() || "U";

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-sidebar text-white lg:flex">
      <div className="flex shrink-0 flex-col items-center px-4 pb-3 pt-7">
        <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#f7f2ec] shadow-md">
          <img
            src="/logo.png"
            alt=""
            className="w-3/4 object-contain mix-blend-multiply"
          />
        </div>
        <p className="mt-3 text-2xl font-extrabold tracking-tight">
          EasyBuy4Me
        </p>
      </div>

      <nav
        aria-label="Main"
        className="min-h-0 flex-1 space-y-6 overflow-y-auto px-3 py-4 [scrollbar-width:none]"
      >
        <div className="space-y-1">
          {tabs
            .filter((tab) => tab.key !== "me")
            .map((tab) => (
              <SideLink
                key={tab.key}
                to={tab.to}
                icon={tab.icon}
                label={tab.long || tab.label}
                active={matchesPath(pathname, tab.match)}
              />
            ))}
        </div>

        <div className="space-y-1">
          <p className="px-4 pb-1 text-[11px] font-bold uppercase tracking-wider text-white/45">
            Activity
          </p>
          {secondary.map((item) => (
            <SideLink
              key={item.to}
              to={item.to}
              icon={item.icon}
              label={item.label}
              active={matchesPath(pathname, item.match)}
              badge={item.badge ? unread : 0}
            />
          ))}
        </div>
      </nav>

      <div className="shrink-0 px-3">
        <SideLink
          to="/account/profile"
          icon={User}
          label="My account"
          active={matchesPath(pathname, ["/account"])}
        />
      </div>

      <div className="m-3 flex shrink-0 items-center gap-3 rounded-2xl bg-black/20 p-3">
        <UserAvatar user={user} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#a30608] font-bold">
          {initial}
        </UserAvatar>

        <div className="min-w-0 flex-1" title={user?.email}>
          <p className="truncate text-sm font-bold">
            {user?.full_name || roleLabel}
          </p>
          <p className="truncate text-xs text-white/60">{roleLabel}</p>
        </div>

        <LogoutButton
          labelClassName="sr-only"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 transition hover:bg-cream hover:text-primary"
        />
      </div>
    </aside>
  );
}