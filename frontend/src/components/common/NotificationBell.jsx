import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell } from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import reviewService from "../../services/reviewService";

export default function NotificationBell({ className }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await reviewService.getNotifications();
      setItems(response.data?.notifications || []);
      setUnread(response.data?.unread || 0);
    } catch {
      // A failed check should not interrupt the page.
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, [load]);

  const toggle = async () => {
    setOpen(!open);
    if (!open && unread) {
      setUnread(0);
      await reviewService.markNotificationsRead().catch(() => {});
    }
  };

  const linkFor = (item) => {
    if (["admin", "super_admin"].includes(user?.role)) {
      if (/resolution|replied|withdraw|refund/i.test(item.title)) return "/admin/withdrawals";
      return item.title === "New order"
        ? "/admin/orders"
        : item.title === "Extension requested"
          ? `/admin/groups/${item.group_id}`
          : `/admin/groups/${item.group_id}`;
    }
    // Bank-detail requests open the page where the refund account is managed.
    if (/bank details/i.test(item.title)) return "/account/bank";
    const base = user?.role === "group_leader" ? "/group-leader" : "/member";
    return `${base}/groups/${item.group_id}`;
  };

  return (
    <div className="relative">
      <button type="button" onClick={toggle} className={`relative ${className}`}
        aria-label={`Notifications, ${unread} unread`} aria-expanded={open}>
        <Bell size={19} />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-primary-dark px-1 text-xs font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-20 z-40 max-h-96 overflow-y-auto rounded-2xl border border-line bg-cream p-2 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-14 sm:w-80">
          {items.length === 0 && (
            <p className="p-4 text-sm text-text-muted">No notifications yet.</p>
          )}
          {items.map((item) => (
            <Link key={item.id} to={linkFor(item)} onClick={() => setOpen(false)}
              className="block rounded-xl p-3 hover:bg-white">
              <p className="text-sm font-bold text-text">{item.title}</p>
              <p className="text-xs text-text-muted">{item.message}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}