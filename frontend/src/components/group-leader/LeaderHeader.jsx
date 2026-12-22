import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Bell } from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import { getLeaderRouteMeta } from "./leaderNav";
import { firstNameOf, getGreeting } from "../../utils/memberFormat";

function BellLink({ unread, to, className }) {
  return (
    <Link
      to={to}
      aria-label={`Notifications, ${unread} unread`}
      className={`relative flex items-center justify-center ${className}`}
    >
      <Bell size={20} />
      {unread > 0 && (
        <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-primary-dark px-1 text-center text-[10px] font-bold leading-5 text-white">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}

export default function LeaderHeader({ unread = 0, own = "/group-leader" }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const meta = getLeaderRouteMeta(pathname, own);
  const initial = firstNameOf(user, "U").charAt(0).toUpperCase();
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
      <header className="sticky top-0 z-30 border-b border-line/70 bg-page/95 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
        <div className="mx-auto flex h-14 max-w-4xl items-center gap-2 px-4 sm:px-6">
          {meta.root ? (
            meta.home ? (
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
            ) : (
              <p className="min-w-0 flex-1 truncate text-xl font-extrabold tracking-tight text-text">
                {meta.title}
              </p>
            )
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-1">
              <button
                type="button"
                onClick={goBack}
                aria-label="Go back"
                className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-text transition active:bg-black/5"
              >
                <ArrowLeft size={22} />
              </button>
              <p className="min-w-0 truncate text-lg font-extrabold tracking-tight text-text">
                {meta.title}
              </p>
            </div>
          )}

          <BellLink
            unread={unread}
            to={bellTo}
            className="h-11 w-11 shrink-0 rounded-full bg-cream text-primary shadow-sm transition active:scale-95"
          />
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