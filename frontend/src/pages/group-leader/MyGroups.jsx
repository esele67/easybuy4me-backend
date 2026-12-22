import { Link, useSearchParams } from "react-router-dom";
import { Plus, ShoppingBag, Users } from "lucide-react";

import groupLeaderService from "../../services/groupLeaderService";
import useLoad from "../../components/group-leader/useLoad";
import useMyGroupStanding, { isJoinedMembership } from "../../hooks/useMyGroupStanding";
import ProductThumb from "../../components/ui/ProductThumb";
import Skeleton from "../../components/ui/Skeleton";
import { PaymentBadge } from "../../components/groups/PaymentStatus";
import {
  EmptyState,
  ErrorBanner,
  ListRow,
  PageHeading,
  RowGroup,
  StatusPill,
} from "../../components/member/ui";
import {
  Chip,
  ChipRow,
  primaryButtonClass,
} from "../../components/member/controls";
import { money } from "../../utils/memberFormat";

const thumb = (product, fallback) => (
  <ProductThumb
    product={{ name: product?.name || fallback, image: product?.image_url || "" }}
    size="h-12 w-12"
  />
);

export default function LeaderMyGroups() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "joined" ? "joined" : "lead";

  const led = useLoad(() => groupLeaderService.getDashboard());
  const standing = useMyGroupStanding();

  const groups = led.data?.groups || [];
  const ledIds = new Set(groups.map((g) => String(g.id)));
  const joined = standing.memberships
    .filter(isJoinedMembership)
    .filter((m) => !ledIds.has(String(m.group_id)));

  const loading = led.loading || standing.loading;

  return (
    <div className="space-y-4">
      <PageHeading
        title="My groups"
        subtitle="What you manage, and what you have joined."
        action={
          <Link to="/group-leader/browse" className={primaryButtonClass}>
            <Plus size={17} />
            Request a group
          </Link>
        }
      />

      <ChipRow label="Which groups">
        <Chip active={tab === "lead"} count={groups.length} onClick={() => setParams({})}>
          Groups I lead
        </Chip>
        <Chip active={tab === "joined"} count={joined.length} onClick={() => setParams({ tab: "joined" })}>
          Groups I&apos;ve joined
        </Chip>
      </ChipRow>

      <ErrorBanner
        message={led.error || standing.error}
        onRetry={() => {
          led.reload();
          standing.refresh();
        }}
      />

      {loading ? (
        <Skeleton className="h-56 w-full rounded-2xl" />
      ) : tab === "lead" ? (
        groups.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No groups yet"
            message="Request a group from a product."
            action={{ label: "Browse products", to: "/group-leader/browse" }}
          />
        ) : (
          <RowGroup>
            {groups.map((group) => (
              <ListRow
                key={group.id}
                to={`/group-leader/groups/${group.id}`}
                leading={thumb(group.product, group.name)}
                title={group.name}
                subtitle={
                  group.approval_status === "pending"
                    ? "Waiting for Admin approval"
                    : group.approval_status === "rejected"
                      ? "Request declined"
                      : `${group.reserved_quantity}/${group.target_quantity} units · ${money(
                          group.money.outstanding
                        )} outstanding${
                          group.review_status ? ` · review ${group.review_status}` : ""
                        }`
                }
                trailing={
                  group.approval_status === "approved" ? (
                    <StatusPill status={group.status} />
                  ) : (
                    <StatusPill
                      status={group.approval_status === "pending" ? "pending" : "rejected"}
                      label={group.approval_status === "pending" ? "Awaiting approval" : "Declined"}
                    />
                  )
                }
              />
            ))}
          </RowGroup>
        )
      ) : joined.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="You haven't joined another group"
          message="Groups you join as a member appear here."
        />
      ) : (
        <RowGroup>
          {joined.map((membership) => {
            const entry = standing.byMembershipId.get(String(membership.id));

            return (
              <ListRow
                key={membership.id}
                to={`/group-leader/groups/${membership.group_id}`}
                leading={thumb(membership.group?.product, membership.group?.name)}
                title={membership.group?.name}
                subtitle={`${membership.quantity} unit(s) · ${money(
                  membership.amount_due
                )}`}
                trailing={entry && <PaymentBadge state={entry.state} />}
              />
            );
          })}
        </RowGroup>
      )}

      {/* Phones: a floating + button, like a native app. Desktop has the
          "New group" button in the page heading. */}
      <Link
        to="/group-leader/browse"
        aria-label="Create a new group"
        className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-primary-dark text-white shadow-lg shadow-primary-dark/30 transition active:scale-95 lg:hidden"
      >
        <Plus size={26} />
      </Link>
    </div>
  );
}
