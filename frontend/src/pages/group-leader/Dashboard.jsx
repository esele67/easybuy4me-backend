import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, Plus } from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import groupLeaderService from "../../services/groupLeaderService";
import Skeleton from "../../components/ui/Skeleton";
import LeaderWelcomeCard from "../../components/group-leader/LeaderWelcomeCard";
import { InstallCard } from "../../components/member/PwaBanners";
import {
  Card,
  ErrorBanner,
  IconTile,
  ListRow,
  PageHeading,
  ProgressBar,
  RowGroup,
  SectionHeader,
} from "../../components/member/ui";
import { primaryButtonClass } from "../../components/member/controls";
import { firstNameOf, money } from "../../utils/memberFormat";
import { markWelcomeShown, shouldShowWelcome } from "../../utils/welcomeSession";

// Which group tab each kind of action belongs to.
const TAB_FOR = {
  unpaid_members: "members",
  find_replacement: "withdrawals",
  replacement_overdue: "withdrawals",
  admin_needs_information: "withdrawals",
  confirm_reduction: "withdrawals",
};

const percent = (value, total) =>
  total > 0 ? Math.min(100, (value / total) * 100) : 0;

// Finds the dashboard payload whether the service returns the bare payload,
// the response body, or the whole response.
const unwrap = (body) => {
  let node = body;

  for (let depth = 0; depth < 3 && node; depth += 1) {
    if (node.stats) return node;
    node = node.data;
  }

  return null;
};

// Starts in a loading state, so the screen never shows an empty dashboard
// before the real data has arrived, and refreshes when you come back to it.
function useDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError("");
    }

    try {
      const payload = unwrap(await groupLeaderService.getDashboard());
      if (!alive.current) return;

      if (!payload) {
        throw new Error("The dashboard returned an unexpected response.");
      }

      setData(payload);
      setError("");
    } catch (err) {
      if (alive.current && !silent) {
        setError(
          err?.response?.data?.message ||
            err?.message ||
            "Unable to load your dashboard. Please try again."
        );
      }
    } finally {
      if (alive.current && !silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") load({ silent: true });
    };

    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  return { data, error, loading, reload: () => load() };
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-72 w-full rounded-3xl" />
      <Skeleton className="h-40 w-full rounded-2xl" />
    </div>
  );
}

export default function GroupLeaderDashboard() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useDashboard();

  // Once per login, a leader who already has groups sees the welcome card too.
  const [sessionWelcome] = useState(() => shouldShowWelcome(user));

  useEffect(() => {
    if (sessionWelcome) markWelcomeShown(user);
  }, [sessionWelcome, user]);

  if (loading || (!data && !error)) return <DashboardSkeleton />;

  if (!data) {
    return (
      <div className="space-y-4">
        <ErrorBanner message={error} onRetry={reload} />
      </div>
    );
  }

  const stats = data.stats || {};
  const actions = data.actions || [];
  const groups = data.groups || [];
  const mine = data.my_money || {};

  const name = firstNameOf(user, "Leader");
  const hasNoGroups = groups.length === 0 && Number(stats.groups_led || 0) === 0;
  const showWelcome = hasNoGroups || sessionWelcome;

  const counts = [
    ["Groups you lead", stats.groups_led ?? 0],
    ["Groups joined", stats.groups_joined ?? 0],
    ["Members", stats.total_members ?? 0],
    ["Open", stats.active_groups ?? 0],
    ["In review", stats.awaiting_review ?? 0],
    ["Need attention", stats.needing_attention ?? 0],
  ];

  const showCounts =
    !hasNoGroups || Number(stats.groups_joined || 0) > 0;

  return (
    <div className="space-y-6">
      <ErrorBanner message={error} onRetry={reload} />

      <PageHeading
        title={`Hello, ${name}`}
        subtitle="What your groups need from you."
      />

      <div className="space-y-6 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-8 lg:space-y-0">
        <div className="min-w-0 space-y-6">
          {showWelcome && (
            <LeaderWelcomeCard name={name} hasGroups={!hasNoGroups} />
          )}

          {!hasNoGroups && (
            <section>
              <SectionHeader title="To do" />
              <RowGroup>
                {actions.length === 0 ? (
                  <ListRow
                    icon={CheckCircle2}
                    title="You're all caught up"
                    subtitle="Nothing needs your attention right now."
                    chevron={false}
                  />
                ) : (
                  actions.map((action) => (
                    <ListRow
                      key={`${action.group_id}-${action.type}-${action.message}`}
                      to={`/group-leader/groups/${action.group_id}?tab=${
                        TAB_FOR[action.type] || "overview"
                      }`}
                      leading={<IconTile icon={AlertCircle} tone="red" />}
                      title={action.group_name}
                      subtitle={action.message}
                    />
                  ))
                )}
              </RowGroup>
            </section>
          )}

          {groups.length > 0 && (
            <section>
              <SectionHeader title="Group progress" to="/group-leader/groups" />
              <div className="grid gap-3 xl:grid-cols-2">
                {groups.slice(0, 6).map((group) => {
                  const paid = Number(group.money?.net_confirmed || 0);
                  const due = Number(group.money?.amount_due || 0);

                  return (
                    <Link
                      key={group.id}
                      to={`/group-leader/groups/${group.id}`}
                    >
                      <Card className="space-y-2 p-4 transition active:opacity-70">
                        <p className="truncate text-sm font-extrabold text-text">
                          {group.name}
                        </p>
                        <p className="text-xs text-text-muted">
                          {group.reserved_quantity} of {group.target_quantity}{" "}
                          units · {money(paid)} of {money(due)} paid
                        </p>
                        <ProgressBar
                          confirmed={percent(paid, due)}
                          className="!bg-gray-100"
                        />
                        <p className="text-xs text-text-muted">
                          {group.orders_placed} order(s) placed,{" "}
                          {group.orders_completed} completed
                        </p>
                      </Card>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          {!hasNoGroups && (
            <Link
              to="/group-leader/browse"
              className={`flex w-full ${primaryButtonClass}`}
            >
              <Plus size={17} />
              Start a group
            </Link>
          )}

          {showCounts && (
            <Card className="grid grid-cols-3 gap-y-4 p-4 text-center">
              {counts.map(([label, value]) => (
                <div key={label}>
                  <p className="text-2xl font-extrabold text-text">{value}</p>
                  <p className="text-[11px] font-semibold text-text-muted">
                    {label}
                  </p>
                </div>
              ))}
            </Card>
          )}

          <Card className="p-4">
            <p className="text-sm font-extrabold text-text">
              Your own purchases
            </p>
            <p className="mt-1 text-xs text-text-muted">
              Paid {money(mine.net_confirmed)} · Outstanding{" "}
              {money(mine.outstanding)}
            </p>
          </Card>

          <InstallCard />
        </aside>
      </div>
    </div>
  );
}