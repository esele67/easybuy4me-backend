// pages/member/MyGroups.jsx
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Eye, ShoppingBag, Wallet } from "lucide-react";

import memberService from "../../services/memberService";
import useMyGroupStanding from "../../hooks/useMyGroupStanding";
import ProductThumb from "../../components/ui/ProductThumb";
import Skeleton from "../../components/ui/Skeleton";
import { PaymentBadge } from "../../components/groups/PaymentStatus";
import {
  EmptyState,
  ErrorBanner,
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

const CARD = "shadow-[0_1px_2px_rgba(0,0,0,0.05)]";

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

// Wallet-style summary at the top of the page.
function Summary({ totals, groups }) {
  return (
    <section className="rounded-3xl bg-primary-dark p-5 text-white">
      <p className="text-sm font-medium text-white/70">Paid so far</p>
      <p className="mt-1 break-words text-[34px] font-extrabold leading-none tracking-tight">
        {money(totals.paid)}
      </p>

      {totals.due > 0 && (
        <>
          <p className="mt-1.5 text-sm text-white/75">
            of {money(totals.due)} across active groups
          </p>
          <ProgressBar
            variant="light"
            className="mt-4"
            confirmed={percent(totals.paid, totals.due)}
          />
        </>
      )}

      <dl className="mt-5 grid grid-cols-2 divide-x divide-white/15 rounded-2xl bg-[#fff]/10 py-3 text-center">
        <div>
          <dd className="text-xl font-extrabold">{groups}</dd>
          <dt className="text-xs text-white/70">
            {groups === 1 ? "Group" : "Groups"}
          </dt>
        </div>
        <div>
          <dd className="text-xl font-extrabold">{totals.units}</dd>
          <dt className="text-xs text-white/70">
            {totals.units === 1 ? "Unit" : "Units"}
          </dt>
        </div>
      </dl>
    </section>
  );
}

// One purchase: product and status on top, money and progress in the
// middle, the two actions at the bottom.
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
    <article className={`min-w-0 rounded-2xl bg-white p-4 ${CARD}`}>
      <div className="flex items-start gap-3">
        <ProductThumb
          product={{
            name: product.name || group.name,
            image: product.image_url || "",
          }}
          size="h-16 w-16"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="line-clamp-2 text-[15px] font-bold leading-5 text-text">
              {product.name || "Product"}
            </p>
            <PaymentBadge state={state} />
          </div>
          <p className="mt-0.5 truncate text-[13px] text-text-muted">
            {group.name || "Purchasing group"} · {membership.quantity || 0}{" "}
            {product.unit || "unit(s)"}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <StatusPill status={membership.status} />
            <span className="text-xs text-text-muted">
              Joined {formatDate(membership.joined_at)}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-text-muted">Paid</p>
            <p
              className={`truncate text-xl font-extrabold leading-tight ${
                state === "paid" ? "text-green-700" : "text-text"
              }`}
            >
              {money(submitted)}
            </p>
          </div>
          <div className="min-w-0 text-right">
            <p className="text-[11px] font-medium text-text-muted">
              Amount due
            </p>
            <p className="truncate text-sm font-bold text-text">{money(due)}</p>
          </div>
        </div>

        <ProgressBar
          className="mt-2.5"
          confirmed={percent(confirmed, due)}
          pending={percent(pending, due)}
        />

        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted">
          <span>Group price {money(group.bulk_price)}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            Group <StatusPill status={group.status} />
          </span>
        </p>
      </div>

      <div
        className={`mt-4 grid gap-2 ${canViewGroup ? "grid-cols-2" : "grid-cols-1"}`}
      >
        {canViewGroup && (
          <Link
            to={`/member/groups/${membership.group_id}`}
            className={`${secondaryButtonClass} !h-11 !px-3`}
          >
            <Eye size={16} />
            View group
          </Link>
        )}
        <Link
          to={`/member/contributions?membership_id=${membership.id}`}
          className={`${primary ? primaryButtonClass : secondaryButtonClass} !h-11 !px-3`}
        >
          <Wallet size={16} />
          {actionLabel}
        </Link>
      </div>
    </article>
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
        <Skeleton className="h-44 w-full rounded-3xl" />
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-56 w-full rounded-2xl" />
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
          <Summary totals={totals} groups={memberships.length} />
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
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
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