import { Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, ChevronLeft } from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import UserAvatar from "../common/UserAvatar";
import { getLeaderRouteMeta } from "./leaderNav";
import { firstNameOf, getGreeting } from "../../utils/memberFormat";

// Same header as the member app. Set to false if your logo.png has a
// transparent background and you want it directly on the header.
const LOGO_ON_TILE = true;

// "Amaka Eze" -> "AE", "Amaka" -> "A"
const initialsOf = (user) => {
  const parts = String(user?.full_name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();

  return (
    parts[0].charAt(0) + parts[parts.length - 1].charAt(0)
  ).toUpperCase();
};

// Outlined round button with a red count badge on its corner.
function BellLink({ unread, to, className }) {
  return (
    <Link
      to={to}
      aria-label={`Notifications, ${unread} unread`}
      className={`relative flex items-center justify-center ${className}`}
    >
      <Bell size={20} />
      {unread > 0 && (
        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-dark px-1 text-[11px] font-bold leading-none text-white ring-2 ring-page">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}

function Brand() {
  return (
    <Link
      to="/group-leader/dashboard"
      aria-label="EasyBuy4Me home"
      className="flex min-w-0 flex-1 items-center gap-2.5 transition-opacity active:opacity-70"
    >
      {LOGO_ON_TILE ? (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f7f2ec] shadow-sm">
          <img
            src="/logo.png"
            alt=""
            className="h-7 w-7 object-contain mix-blend-multiply"
          />
        </span>
      ) : (
        <img src="/logo.png" alt="" className="h-10 w-10 shrink-0 object-contain" />
      )}
      <span className="truncate text-xl font-extrabold tracking-tight text-text">
        EasyBuy<span className="text-primary">4</span>Me
      </span>
    </Link>
  );
}

export default function LeaderHeader({ unread = 0, own = "/group-leader" }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const meta = getLeaderRouteMeta(pathname, own);
  const bellTo = `${own}/notifications`;

  const goBack = () => {
    // Go back in history when there is somewhere to go, otherwise go to the
    // parent screen (for example after opening a link directly).
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate(meta.fallback || "/group-leader/dashboard", { replace: true });
  };

  return (
    <>
      {/* Phones and tablets */}
      <header className="sticky top-0 z-30 bg-page/90 pt-[env(safe-area-inset-top)] backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex h-16 max-w-4xl items-center gap-3 px-4 sm:px-6">
          {meta.home && <Brand />}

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
            to={bellTo}
            className="h-11 w-11 shrink-0 rounded-full border-2 border-line bg-white text-text transition active:scale-95"
          />

          {meta.home && (
            <Link
              to="/account/profile"
              aria-label="My account"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-dark text-[15px] font-bold text-white transition active:scale-95"
            >
              <UserAvatar
                user={user}
                className="flex h-full w-full items-center justify-center rounded-full"
              >
                {initialsOf(user)}
              </UserAvatar>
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
            to={bellTo}
            className="h-11 w-11 rounded-full border-2 border-line bg-white text-text transition hover:border-primary hover:text-primary"
          />
          <Link
            to="/account/profile"
            className="flex items-center gap-3"
            aria-label="My account"
          >
            <UserAvatar user={user} className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-dark font-bold text-white">
              {initialsOf(user)}
            </UserAvatar>
            <span className="max-w-40 truncate text-sm font-bold">
              {user?.full_name}
            </span>
          </Link>
        </div>
      </header>
    </>
  );
}