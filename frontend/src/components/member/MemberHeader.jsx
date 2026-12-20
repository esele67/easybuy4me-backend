// components/member/MemberHeader.jsx
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ChevronLeft, Bell } from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import { getRouteMeta } from "./memberNav";
import { firstNameOf, getGreeting } from "../../utils/memberFormat";

function BellLink({ unread, className }) {
  return (
    <Link
      to="/member/notifications"
      aria-label={`Notifications, ${unread} unread`}
      className={`relative flex items-center justify-center ${className}`}
    >
      <Bell size={22} />
      {unread > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-page">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}

export default function MemberHeader({ unread = 0 }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const meta = getRouteMeta(pathname);
  const initial = firstNameOf(user, "U").charAt(0).toUpperCase();

  const goBack = () => {
    // Go back in history when there is somewhere to go, otherwise go to the
    // parent screen (for example after opening a link directly).
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate(meta.fallback || "/member/dashboard", { replace: true });
  };

  return (
    <>
      {/* Phones and tablets */}
      <header className="sticky top-0 z-30 bg-page/90 pt-[env(safe-area-inset-top)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex h-14 max-w-4xl items-center gap-2 px-4 sm:px-6">
          {meta.home && (
            // Home: logo on the left; bell and avatar on the right
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream shadow-sm">
                <img
                  src="/logo.png"
                  alt=""
                  className="h-6 w-6 object-contain mix-blend-multiply"
                />
              </span>
              <p className="truncate text-lg font-extrabold tracking-tight text-primary-dark">
                EasyBuy4Me
              </p>
            </div>
          )}

          {meta.root && !meta.home && (
            // Other main tabs: large left-aligned title
            <h1 className="min-w-0 flex-1 truncate text-[26px] font-extrabold tracking-tight text-text">
              {meta.title}
            </h1>
          )}

          {!meta.root && (
            // Inner screens: back chevron + title
            <div className="flex min-w-0 flex-1 items-center">
              <button
                type="button"
                onClick={goBack}
                aria-label="Go back"
                className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary-dark transition-opacity active:opacity-50"
              >
                <ChevronLeft size={28} strokeWidth={2.2} />
              </button>
              <h1 className="min-w-0 truncate text-lg font-bold text-text">
                {meta.title}
              </h1>
            </div>
          )}

          <BellLink
            unread={unread}
            className={`h-11 w-11 shrink-0 rounded-full transition-opacity active:opacity-50 ${
              meta.home ? "bg-white text-text shadow-sm" : "text-text"
            }`}
          />

          {meta.home && (
            <Link
              to="/account/profile"
              aria-label="My account"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-dark text-sm font-bold text-white transition-opacity active:opacity-60"
            >
              {initial}
            </Link>
          )}
        </div>
      </header>

      {/* Desktop */}
      <header className="sticky top-0 z-20 hidden h-20 items-center justify-between gap-4 bg-page px-9 lg:flex">
        <div className="min-w-0">
          <p className="truncate text-2xl font-bold">
            {getGreeting()}, {firstNameOf(user)}
          </p>
          <p className="text-sm text-text-muted">
            {new Date().toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-4">
          <BellLink
            unread={unread}
            className="h-11 w-11 rounded-full bg-cream text-primary shadow-sm transition hover:bg-primary hover:text-white"
          />
          <Link
            to="/account/profile"
            className="flex items-center gap-3"
            aria-label="My account"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary font-bold text-white">
              {initial}
            </span>
            <span className="max-w-40 truncate text-sm font-bold">
              {user?.full_name}
            </span>
          </Link>
        </div>
      </header>
    </>
  );
}