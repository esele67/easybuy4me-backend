import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bell,
  BellOff,
  CalendarClock,
  Landmark,
  RefreshCw,
  ShoppingBag,
  Truck,
  Undo2,
  Users,
  Wallet,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import useMemberNotifications from "../../hooks/useMemberNotifications";
import Skeleton from "../../components/ui/Skeleton";
import {
  Card,
  EmptyState,
  ErrorBanner,
  IconTile,
  PageHeading,
} from "../../components/member/ui";
import { dayLabel, timeAgo } from "../../utils/memberFormat";

const iconFor = (title = "") => {
  if (/bank/i.test(title)) return Landmark;
  if (/payment|contribution|paid/i.test(title)) return Wallet;
  if (/order/i.test(title)) return ShoppingBag;
  if (/deliver/i.test(title)) return Truck;
  if (/withdraw|refund|resolution|replac/i.test(title)) return Undo2;
  if (/deadline|extension/i.test(title)) return CalendarClock;
  return Users;
};

// Same destinations the old bell used for members and group leaders.
const linkFor = (item, role) => {
  if (/bank details/i.test(item.title)) return "/account/bank";
  if (item.group_id == null) return null;

  const base = role === "group_leader" ? "/group-leader" : "/member";
  return `${base}/groups/${item.group_id}`;
};

const dateOf = (item) => item.created_at || item.createdAt || null;

// Works whether or not the API sends a per-item read flag. Without one, the
// newest `unread` items are the new ones.
const detectFresh = (items, unread) =>
  new Set(
    items
      .filter((item, index) => {
        const flag =
          item.is_read ??
          item.read ??
          (item.read_at !== undefined ? Boolean(item.read_at) : undefined);

        return flag !== undefined ? !flag : index < unread;
      })
      .map((item) => item.id)
  );

function groupByDay(items) {
  const groups = [];

  items.forEach((item) => {
    const label = dateOf(item) ? dayLabel(dateOf(item)) : "";
    const last = groups[groups.length - 1];

    if (last && last.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  });

  return groups;
}

function NotificationRow({ item, fresh, role }) {
  const Icon = iconFor(item.title);
  const to = linkFor(item, role);

  const body = (
    <>
      <IconTile icon={Icon} tone={fresh ? "brand" : "gray"} />

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-extrabold text-text">{item.title}</p>
          <span className="shrink-0 pt-0.5 text-[11px] font-semibold text-text-muted">
            {timeAgo(dateOf(item))}
          </span>
        </div>
        <p className="mt-0.5 line-clamp-3 text-sm leading-5 text-text-muted">
          {item.message}
        </p>
      </div>

      {fresh && (
        <span
          aria-label="New"
          className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-primary-dark"
        />
      )}
    </>
  );

  const classes = `flex items-start gap-3 px-4 py-4 transition ${
    fresh ? "bg-blush/40" : ""
  } ${to ? "active:bg-blush/70" : ""}`;

  return to ? (
    <Link to={to} className={classes}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}

export default function Notifications() {
  const { user } = useAuth();
  const { items, unread, loading, error, reload, markAllRead } =
    useMemberNotifications();

  const [freshIds, setFreshIds] = useState(() => new Set());
  const handled = useRef(false);

  // Remember which notifications were new when the page opened, then mark
  // them read so the badge clears but the "new" markers stay while you read.
  useEffect(() => {
    if (loading || handled.current) return;
    handled.current = true;

    setFreshIds(detectFresh(items, unread));
    if (unread > 0) markAllRead();
  }, [loading, items, unread, markAllRead]);

  const groups = useMemo(() => groupByDay(items), [items]);

  return (
    <div className="mx-auto w-full max-w-2xl">
      <PageHeading
        title="Notifications"
        subtitle="Updates about your groups, payments and refunds."
      />

      <ErrorBanner message={error} onRetry={() => reload()} />

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-20 w-full rounded-2xl" />
          ))}
        </div>
      ) : items.length === 0 && !error ? (
        <EmptyState
          icon={BellOff}
          title="You're all caught up"
          message="Updates about your groups, payments and refunds will show up here."
        />
      ) : (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-text-muted">
              <Bell size={16} />
              {freshIds.size > 0
                ? `${freshIds.size} new`
                : `${items.length} ${
                    items.length === 1 ? "notification" : "notifications"
                  }`}
            </p>
            <button
              type="button"
              onClick={() => reload({ silent: true })}
              aria-label="Refresh notifications"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-text-muted shadow-sm transition active:scale-95"
            >
              <RefreshCw size={16} />
            </button>
          </div>

          {groups.map((group, index) => (
            <section key={`${group.label}-${index}`}>
              {group.label && (
                <h2 className="mb-2 px-1 text-xs font-extrabold uppercase tracking-wider text-text-muted">
                  {group.label}
                </h2>
              )}
              <Card className="divide-y divide-line overflow-hidden">
                {group.items.map((item) => (
                  <NotificationRow
                    key={item.id}
                    item={item}
                    fresh={freshIds.has(item.id)}
                    role={user?.role}
                  />
                ))}
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}