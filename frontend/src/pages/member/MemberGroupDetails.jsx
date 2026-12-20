import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, RefreshCw, Undo2, Wallet } from "lucide-react";

import memberService from "../../services/memberService";
import ProductThumb from "../../components/ui/ProductThumb";
import Skeleton from "../../components/ui/Skeleton";
import ReviewActions from "../../components/groups/ReviewActions";
import GroupActions from "../../components/groups/GroupActions";
import WithdrawalResolution from "../../components/groups/WithdrawalResolution";
import {
  Card,
  ErrorBanner,
  Pill,
  ProgressBar,
  SectionHeader,
  StatusPill,
} from "../../components/member/ui";
import {
  primaryButtonClass,
  secondaryButtonClass,
} from "../../components/member/controls";
import { money, titleCase } from "../../utils/memberFormat";

const PAYMENT = {
  paid: ["Paid", "green"],
  partially_paid: ["Partially paid", "amber"],
  yet_to_pay: ["Yet to pay", "red"],
  withdrawal_requested: ["Withdrawal requested", "purple"],
  withdrawn: ["Withdrawn", "gray"],
  removed: ["Removed", "gray"],
};

const REVIEW = {
  pending: "Waiting for the group leader or an admin to review.",
  approved: "Approved after review.",
  rejected: "Rejected. It needs correction before it can be approved.",
};

// payment_deadline is a date only (YYYY-MM-DD).
const deadlineText = (value) => {
  if (!value) return "No deadline";

  const [year, month, day] = value.split("-").map(Number);
  const due = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const days = Math.round((due - today) / 86400000);
  const date = due.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  if (days < 0) return `${date} (passed)`;
  if (days === 0) return `${date} (due today)`;
  return `${date} (${days} day${days === 1 ? "" : "s"} left)`;
};

function FactRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3">
      <dt className="text-sm text-text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-right text-sm font-bold text-text">
        {value}
      </dd>
    </div>
  );
}

function MemberRow({ member }) {
  const [label, tone] = PAYMENT[member.payment_status] || PAYMENT.yet_to_pay;

  return (
    <li className="px-4 py-3.5">
      <div className="flex items-center gap-3">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${
            member.is_you
              ? "bg-primary-dark text-white"
              : "bg-blush text-primary-dark"
          }`}
        >
          {String(member.full_name || "?").charAt(0).toUpperCase()}
        </span>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-text">
            {member.full_name}
            {member.is_you && " (you)"}
          </p>
          <p className="truncate text-xs capitalize text-text-muted">
            {member.quantity} unit(s) · {member.membership_status}
          </p>
        </div>

        <Pill tone={tone}>{label}</Pill>
      </div>

      {member.amount_paid !== undefined && (
        <dl className="mt-3 grid grid-cols-3 gap-3 rounded-xl bg-cream p-3 text-xs">
          {[
            ["Due", member.amount_due],
            ["Paid", member.amount_paid],
            ["Outstanding", member.outstanding],
          ].map(([title, value]) => (
            <div key={title} className="min-w-0">
              <dt className="text-text-muted">{title}</dt>
              <dd className="break-words text-sm font-extrabold text-text">
                {money(value)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

export default function MemberGroupDetails({ id }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      setError("");

      try {
        const response = await memberService.getGroupDetails(id);
        setData(response?.data || null);
      } catch (err) {
        setData(null);
        setError(err.response?.data?.message || "Unable to load this group.");
      } finally {
        setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    load();
  }, [load]);

  const backLink = (
    <Link
      to="/member/groups"
      className="mb-4 hidden items-center gap-2 text-sm font-semibold text-text-muted transition hover:text-primary lg:inline-flex"
    >
      <ArrowLeft size={18} />
      Back to my purchases
    </Link>
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-44 w-full rounded-3xl" />
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-48 w-full rounded-2xl" />
      </div>
    );
  }

  if (!data) {
    return (
      <div>
        {backLink}
        <ErrorBanner message={error || "Unable to load this group."} onRetry={() => load()} />
      </div>
    );
  }

  const { group, summary, review, members, viewer } = data;
  const product = {
    name: group.product?.name || group.name,
    image: group.product?.image_url || "",
  };

  const totals = viewer.can_see_amounts
    ? members
        .filter((m) => !["withdrawn", "removed"].includes(m.membership_status))
        .reduce(
          (sum, m) => ({
            paid: sum.paid + Number(m.amount_paid),
            outstanding: sum.outstanding + Number(m.outstanding),
          }),
          { paid: 0, outstanding: 0 }
        )
    : null;

  const me = members.find((member) => member.is_you);
  const canPay =
    Boolean(me) &&
    Boolean(data.my_membership_id) &&
    me.membership_status === "active";

  const facts = [
    ["Group status", titleCase(group.status)],
    [
      "Units reserved",
      `${summary.reserved_quantity} of ${group.target_quantity}`,
    ],
    ["Members", summary.member_count],
    ["Not fully paid", summary.unpaid_count],
    ["Payment deadline", deadlineText(group.payment_deadline)],
    ["Review", titleCase(review?.status || "Not started")],
    ...(totals
      ? [
          ["Confirmed paid", money(totals.paid)],
          ["Outstanding", money(totals.outstanding)],
        ]
      : []),
  ];

  return (
    <div className="mx-auto w-full max-w-3xl">
      {backLink}

      <div className="space-y-5">
        <section className="rounded-3xl border border-line bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center gap-4">
            <ProductThumb product={product} size="h-16 w-16" />
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-xl font-extrabold leading-tight text-text">
                {product.name}
              </h1>
              <p className="mt-0.5 text-sm text-text-muted">
                {group.name} · Led by {group.leader_name || "group leader"}
              </p>
              <div className="mt-2">
                <StatusPill status={group.status} />
              </div>
            </div>
            <button
              type="button"
              onClick={() => load({ silent: true })}
              aria-label="Refresh"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cream text-primary transition active:scale-95"
            >
              <RefreshCw size={17} />
            </button>
          </div>

          <div className="mt-5 rounded-2xl bg-primary-dark p-4 text-white">
            <div className="flex justify-between gap-3 text-sm font-bold">
              <p>
                {summary.paid_count} of {summary.member_count} members fully
                paid
              </p>
              <p>{summary.progress_percent}%</p>
            </div>
            <div className="mt-3">
              <ProgressBar
                variant="light"
                confirmed={Number(summary.progress_percent) || 0}
                label="Group payment progress"
              />
            </div>
          </div>

          {review && (
            <p className="mt-4 rounded-xl bg-blush p-3 text-sm font-semibold text-primary-dark">
              {REVIEW[review.status]}
              {review.note && ` Note: ${review.note}`}
            </p>
          )}
        </section>

        {me && (
          <section>
            <SectionHeader title="Your membership" />
            <Card className="p-4">
              <MemberRow member={me} />
              {(canPay || me) && (
                <div className="mt-3 grid gap-2 px-4 pb-1 sm:grid-cols-2">
                  {canPay && (
                    <Link
                      to={`/member/contributions?membership_id=${data.my_membership_id}`}
                      className={primaryButtonClass}
                    >
                      <Wallet size={17} />
                      Payments
                    </Link>
                  )}
                  <Link to="/member/withdrawals" className={secondaryButtonClass}>
                    <Undo2 size={17} />
                    Withdrawals
                  </Link>
                </div>
              )}
            </Card>
          </section>
        )}

        <section>
          <SectionHeader title="Group summary" />
          <Card className="overflow-hidden">
            <dl className="divide-y divide-line">
              {facts.map(([label, value]) => (
                <FactRow key={label} label={label} value={value} />
              ))}
            </dl>
          </Card>
        </section>

        <GroupActions data={data} onDone={() => load({ silent: true })} />

        {viewer.is_leader && (
          <WithdrawalResolution
            groupId={group.id}
            onDone={() => load({ silent: true })}
          />
        )}

        <ReviewActions
          groupId={group.id}
          actions={data.actions}
          history={data.history}
          onDone={() => load({ silent: true })}
        />

        <section>
          <SectionHeader
            title="Group members"
            subtitle={`${members.length} ${
              members.length === 1 ? "member" : "members"
            }`}
          />
          {members.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line bg-white p-6 text-center text-sm text-text-muted">
              No one has joined this group yet.
            </p>
          ) : (
            <Card className="overflow-hidden">
              <ul className="divide-y divide-line">
                {members.map((member) => (
                  <MemberRow key={member.id} member={member} />
                ))}
              </ul>
            </Card>
          )}
        </section>
      </div>
    </div>
  );
}