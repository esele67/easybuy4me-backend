import { Bell, Menu } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import LogoutButton from "./LogoutButton";

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
};

const iconButton =
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cream text-primary shadow-sm transition hover:bg-primary hover:text-white sm:h-11 sm:w-11";

export default function DashboardHeader({ onMenuClick }) {
  const { user } = useAuth();
  const firstName = user?.full_name?.trim()?.split(/\s+/)[0] || "there";
  const initial = firstName.charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-20 flex h-20 items-center justify-between gap-2 bg-page px-3 sm:px-6 lg:px-9">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onMenuClick}
          className="rounded-lg p-2 hover:bg-cream lg:hidden"
          aria-label="Open navigation"
        >
          <Menu size={22} />
        </button>

        <div className="min-w-0">
          <p className="truncate text-sm font-bold sm:text-xl lg:text-2xl">
            {getGreeting()}, {firstName}
          </p>
          <p className="hidden text-sm text-text-muted sm:block">
            {new Date().toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-4">
        <button
          type="button"
          className={iconButton}
          aria-label="Notifications"
          title="Notifications"
        >
          <Bell size={19} />
        </button>

        <span className="hidden h-9 w-px bg-black/10 sm:block" />

        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary font-bold text-white sm:h-11 sm:w-11">
            {initial}
          </span>
          <div className="hidden md:block">
            <p className="max-w-40 truncate text-sm font-bold">
              {user?.full_name}
            </p>
            <p className="text-xs capitalize text-text-muted">
              {String(user?.role || "member").replaceAll("_", " ")}
            </p>
          </div>
        </div>

        <LogoutButton className={iconButton} labelClassName="sr-only" />
      </div>
    </header>
  );
}