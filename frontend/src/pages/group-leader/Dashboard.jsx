import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, Plus, Users } from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import groupLeaderService from "../../services/groupLeaderService";
import useLoad from "../../components/group-leader/useLoad";
import Skeleton from "../../components/ui/Skeleton";
import { InstallCard } from "../../components/member/PwaBanners";
import {
  Card,
  EmptyState,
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

// Which group tab each kind of action belongs to.
const TAB_FOR = {
  unpaid_members: "members",
  find_replacement: "withdrawals",
  replacement_overdue: "withdrawals",
  admin_needs_information: "withdrawals",
  confirm_reduction: "withdrawals",
};

const percent = (value, total) => (total > 0 ? Math.min(100, (value / total) * 100) : 0);

export default function GroupLeaderDashboard() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useLoad(() => groupLeaderService.getDashboard());

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-40 w-full rounded-3xl" />
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
    );
  }
  if (!data) return <ErrorBanner message={error} onRetry={reload} />;

  const { stats, actions, groups, my_money: mine } = data;
  const counts = [
    ["Groups you lead", stats.groups_led],
    ["Groups joined", stats.groups_joined],
    ["Members", stats.total_members],
    ["Open", stats.active_groups],
    ["In review", stats.awaiting_review],
    ["Need attention", stats.needing_attention],
  ];

  return (
    <div className="space-y-6">
      <ErrorBanner message={error} onRetry={reload} />
      <PageHeading title={`Hello, ${firstNameOf(user, "Leader")}`} subtitle="What your groups need from you." />

      <div className="space-y-6 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-8 lg:space-y-0">
        <div className="min-w-0 space-y-6">
          <section>
            <SectionHeader title="To do" />
            <RowGroup>
              {actions.length === 0 ? (
                <EmptyState icon={CheckCircle2} title="Nothing waiting" message="Your groups are up to date." />
              ) : (
                actions.map((action) => (
                  <ListRow
                    key={`${action.group_id}-${action.type}-${action.message}`}
                    to={`/group-leader/groups/${action.group_id}?tab=${TAB_FOR[action.type] || "overview"}`}
                    leading={<IconTile icon={AlertCircle} tone="red" />}
                    title={action.group_name}
                    subtitle={action.message}
                  />
                ))
              )}
            </RowGroup>
          </section>

          <section>
            <SectionHeader title="Group progress" to="/group-leader/groups" />
            {groups.length === 0 ? (
              <EmptyState
                icon={Users}
                title="You don't lead a group yet"
                message="Pick a product and set up your first group."
                action={{ label: "Browse products", to: "/group-leader/browse" }}
              />
            ) : (
              <div className="grid gap-3 xl:grid-cols-2">
                {groups.slice(0, 6).map((group) => (
                  <Link key={group.id} to={`/group-leader/groups/${group.id}`}>
                    <Card className="space-y-2 p-4">
                      <p className="truncate text-sm font-extrabold text-text">{group.name}</p>
                      <p className="text-xs text-text-muted">
                        {group.reserved_quantity} of {group.target_quantity} units ·{" "}
                        {money(group.money.net_confirmed)} of {money(group.money.amount_due)} paid
                      </p>
                      <ProgressBar
                        confirmed={percent(Number(group.money.net_confirmed), Number(group.money.amount_due))}
                        label={`${group.name} payments`}
                      />
                      <p className="text-xs text-text-muted">
                        {group.orders_placed} order(s) placed, {group.orders_completed} completed
                      </p>
                    </Card>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <Link to="/group-leader/browse" className={`flex w-full ${primaryButtonClass}`}>
            <Plus size={17} />
            Start a group
          </Link>
          <Card className="grid grid-cols-3 gap-y-4 p-4 text-center">
            {counts.map(([label, value]) => (
              <div key={label}>
                <p className="text-2xl font-extrabold text-text">{value}</p>
                <p className="text-[11px] font-semibold text-text-muted">{label}</p>
              </div>
            ))}
          </Card>
          <Card className="p-4">
            <p className="text-sm font-extrabold text-text">Your own purchases</p>
            <p className="mt-1 text-xs text-text-muted">
              Paid {money(mine.net_confirmed)} · Outstanding {money(mine.outstanding)}
            </p>
          </Card>
          <InstallCard />
        </aside>
      </div>
    </div>
  );
}
