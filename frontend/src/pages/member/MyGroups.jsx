import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Eye, ShoppingBag, Wallet } from "lucide-react";

import memberService from "../../services/memberService";
import useMyGroupStanding from "../../hooks/useMyGroupStanding";
import ProductThumb from "../../components/ui/ProductThumb";
import Skeleton from "../../components/ui/Skeleton";
import { PaymentBadge } from "../../components/groups/PaymentStatus";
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
  StatusPill,
} from "../../components/member/ui";
import {
  Chip,
  ChipRow,
  primaryButtonClass,
  secondaryButtonClass,
} from "../../components/member/controls";
import { formatDate, money, titleCase } from "../../utils/memberFormat";

const FILTERS = [
  ["all", "All"],
  ["active", "Active"],
  ["leaving", "Leaving"],
  ["past", "Past"],
];

const bucketOf = (membership) => {
  if (membership.status === "active") return "active";
  if (membership.status === "withdrawing") return "leaving";
  return "past";
};

const percent = (value, total) =>
  total > 0 ? Math.min(100, (value / total) * 100) : 0;

// Groups this member leads: same data the old page showed.
function LedGroupsList() {
  const [groups, setGroups] = useState(null);

  useEffect(() => {
    let active = true;

    memberService
      .getLedGroups()
      .then((response) => {
        if (active) setGroups(response?.data?.groups || []);
      })
      .catch(() => {
        if (active) setGroups([]);
      });

    return () => {
      active = false;
    };
  }, []);

  if (!groups || groups.length === 0) return null;

  return (
    <section>
      <SectionHeader
        title="Groups you lead"
        subtitle={`${groups.length} ${groups.length === 1 ? "group" : "groups"}`}
      />
      <RowGroup>
        {groups.map((group) => (
          <ListRow
            key={group.id}
            to={`/member/groups/${group.id}`}
            leading={
              <ProductThumb
                product={{
                  name: group.product?.name || group.name,
                  image: group.product?.image_url || "",
                }}
                size="h-12 w-12"
              />
            }
            title={group.name}
            subtitle={`${group.product?.name || "Purchasing group"}${
              group.review_status ? ` · review ${group.review_status}` : ""
            }`}
            trailing={<StatusPill status={group.status} />}
          />
        ))}
      </RowGroup>
    </section>
  );
}

function MembershipCard({ standing }) {
  const { membership, state, due, confirmed, pending, submitted } = standing;
  const group = membership.group || {};
  const product = group.product || {};

  const canContribute =
    membership.status === "active" && group.status === "open";
  const canViewGroup = ["active", "withdrawing"].includes(membership.status);
  const settled = state === "paid" || state === "submitted";
  const primary = !settled && canContribute;

  let actionLabel = "View payments";
  if (primary) actionLabel = state === "partial" ? "Pay balance" : "Make a payment";

  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <ProductThumb
          product={{
            name: product.name || group.name,
            image: product.image_url || "",
          }}
          size="h-14 w-14"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-extrabold text-text">
            {product.name || "Product"}
          </p>
          <p className="truncate text-xs text-text-muted">
            {group.name || "Purchasing group"} · {membership.quantity || 0}{" "}
            {product.unit || "unit(s)"}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <StatusPill status={membership.status} />
            <PaymentBadge state={state} />
          </div>
        </div>
      </div>

      <div className="mt-4">
        <ProgressBar
          confirmed={percent(confirmed, due)}
          pending={percent(pending, due)}
        />
        <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
          <div>
            <dt className="text-text-muted">Group price</dt>
            <dd className="font-extrabold text-text">
              {money(group.bulk_price)}
            </dd>
          </div>
          <div>
            <dt className="text-text-muted">Amount due</dt>
            <dd className="font-extrabold text-text">{money(due)}</dd>
          </div>
          <div>
            <dt className="text-text-muted">Paid</dt>
            <dd
              className={`font-extrabold ${
                state === "paid" ? "text-green-700" : "text-text"
              }`}
            >
              {money(submitted)}
            </dd>
          </div>
        </dl>
      </div>

      <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted">
        <span>Group</span>
        <StatusPill status={group.status} />
        <span>· Joined {formatDate(membership.joined_at)}</span>
      </p>

      <div
        className={`mt-4 grid gap-2 ${canViewGroup ? "grid-cols-2" : "grid-cols-1"}`}
      >
        {canViewGroup && (
          <Link
            to={`/member/groups/${membership.group_id}`}
            className={`${secondaryButtonClass} !px-3`}
          >
            <Eye size={16} />
            View group
          </Link>
        )}
        <Link
          to={`/member/contributions?membership_id=${membership.id}`}
          className={`${primary ? primaryButtonClass : secondaryButtonClass} !px-3`}
        >
          <Wallet size={16} />
          {actionLabel}
        </Link>
      </div>
    </Card>
  );
}

export default function MyGroups() {
  const { memberships, byMembershipId, loading, error, refresh } =
    useMyGroupStanding();
  const [filter, setFilter] = useState("all");

  const standings = useMemo(
    () =>
      memberships
        .map((membership) => byMembershipId.get(String(membership.id)))
        .filter(Boolean),
    [memberships, byMembershipId]
  );

  const counts = useMemo(
    () => ({
      all: memberships.length,
      active: memberships.filter((m) => bucketOf(m) === "active").length,
      leaving: memberships.filter((m) => bucketOf(m) === "leaving").length,
      past: memberships.filter((m) => bucketOf(m) === "past").length,
    }),
    [memberships]
  );

  const totals = useMemo(() => {
    const live = standings.filter(
      (standing) => standing.membership.status === "active"
    );

    return {
      units: memberships.reduce(
        (sum, membership) => sum + Number(membership.quantity || 0),
        0
      ),
      due: live.reduce((sum, standing) => sum + standing.due, 0),
      paid: live.reduce((sum, standing) => sum + standing.submitted, 0),
    };
  }, [standings, memberships]);

  const shown = standings.filter(
    (standing) => filter === "all" || bucketOf(standing.membership) === filter
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-60 w-full rounded-2xl" />
        <Skeleton className="h-60 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl">
      <PageHeading
        title="My purchases"
        subtitle="Track the purchasing groups you have joined."
      />

      <div className="space-y-6">
        <ErrorBanner message={error} onRetry={() => refresh()} />

        {memberships.length > 0 && (
          <Card className="p-4">
            <dl className="grid grid-cols-3 divide-x divide-line text-center">
              <div className="px-2">
                <dt className="text-xs text-text-muted">Groups</dt>
                <dd className="mt-1 text-2xl font-extrabold text-text">
                  {memberships.length}
                </dd>
              </div>
              <div className="px-2">
                <dt className="text-xs text-text-muted">Units</dt>
                <dd className="mt-1 text-2xl font-extrabold text-text">
                  {totals.units}
                </dd>
              </div>
              <div className="min-w-0 px-2">
                <dt className="text-xs text-text-muted">Paid so far</dt>
                <dd className="mt-1 break-words text-xl font-extrabold text-primary-dark">
                  {money(totals.paid)}
                </dd>
              </div>
            </dl>
            {totals.due > 0 && (
              <div className="mt-4">
                <ProgressBar confirmed={percent(totals.paid, totals.due)} />
                <p className="mt-1.5 text-xs text-text-muted">
                  {money(totals.paid)} of {money(totals.due)} across active
                  groups
                </p>
              </div>
            )}
          </Card>
        )}

        <LedGroupsList />

        <section>
          <SectionHeader
            title="Your memberships"
            subtitle={`${memberships.length} ${
              memberships.length === 1 ? "group" : "groups"
            }`}
          />

          {memberships.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              title="You haven't joined any groups yet"
              message="Browse available products and join a purchasing group to enjoy bulk prices."
              action={{ label: "Browse products", to: "/member/browse" }}
            />
          ) : (
            <div className="space-y-4">
              <ChipRow label="Filter memberships">
                {FILTERS.map(([value, label]) => (
                  <Chip
                    key={value}
                    active={filter === value}
                    count={counts[value]}
                    onClick={() => setFilter(value)}
                  >
                    {label}
                  </Chip>
                ))}
              </ChipRow>

              {shown.length === 0 ? (
                <EmptyState
                  icon={ShoppingBag}
                  title={`No ${titleCase(filter).toLowerCase()} memberships`}
                  message="Try another filter."
                />
              ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                  {shown.map((standing) => (
                    <MembershipCard
                      key={standing.membership.id}
                      standing={standing}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}