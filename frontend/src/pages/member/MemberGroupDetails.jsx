import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ChevronDown,
  Flag,
  History,
  LogOut,
  Phone,
  RefreshCw,
  Undo2,
  UserMinus,
  UserPlus,
  Wallet,
} from "lucide-react";

import memberService from "../../services/memberService";
import ProductThumb from "../../components/ui/ProductThumb";
import UserAvatar from "../../components/common/UserAvatar";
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
import GroupTerms from "../../components/group-leader/GroupTerms";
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

const INACTIVE = ["withdrawn", "removed"];
const ACTIVITY_PREVIEW = 5;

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

// "Today", "Yesterday", "6 Nov" or "26 Oct 2025".
const whenText = (value) => {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const startOfDay = (input) => {
    const copy = new Date(input);
    copy.setHours(0, 0, 0, 0);
    return copy;
  };

  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";

  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
};

const unitsText = (quantity) => {
  const count = Number(quantity) || 0;
  return `${count} unit${count === 1 ? "" : "s"}`;
};

const percentOf = (value, total) =>
  Number(total) > 0
    ? Math.min(100, Math.max(0, (Number(value) / Number(total)) * 100))
    : 0;

// Keeps digits and a leading + so the phone dialler accepts the number.
const dialHref = (phone) => `tel:${String(phone).replace(/[^\d+]/g, "")}`;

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

// One amount per line, so a figure can never be pushed onto a second line.
function AmountLine({ label, value, tone = "text-text" }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <dt className="text-sm text-text-muted">{label}</dt>
      <dd
        className={`whitespace-nowrap text-right text-base font-extrabold tabular-nums ${tone}`}
      >
        {money(value)}
      </dd>
    </div>
  );
}

// The member's profile picture, or their initial when they have none.
function Avatar({ member, highlight = false }) {
  return (
    <UserAvatar
      user={member}
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${
        highlight ? "bg-primary-dark text-white" : "bg-blush text-primary-dark"
      }`}
    >
      {String(member.full_name || "?").charAt(0).toUpperCase()}
    </UserAvatar>
  );
}

// The group leader's contact card. Only the leader's number is ever shown to
// members; other members' phone numbers stay private.
function LeaderContactCard({ name, phone, picture }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <UserAvatar
          user={{ profile_picture_url: picture }}
          alt={name || "Group leader"}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-dark text-base font-extrabold text-white"
        >
          {String(name || "L").charAt(0).toUpperCase()}
        </UserAvatar>

        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-bold text-text">
            {name || "Group leader"}
          </p>
          <p className="text-xs text-text-muted">Group leader</p>

          {phone ? (
            <p className="mt-1 truncate text-sm font-semibold text-text">
              {phone}
            </p>
          ) : (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-text-muted">
              <Phone size={13} className="shrink-0" />
              Phone number not available yet
            </p>
          )}
        </div>

        {phone && (
          <a
            href={dialHref(phone)}
            aria-label={`Call ${name || "the group leader"}`}
            title={`Call ${name || "the group leader"}`}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blush text-primary-dark transition active:scale-90"
          >
            <Phone size={18} />
          </a>
        )}
      </div>

      <p className="mt-3 text-xs leading-5 text-text-muted">
        Call your group leader if you have a question about this group. Other
        members' phone numbers are kept private.
      </p>
    </Card>
  );
}

// The signed-in member's own card: units, status and a clean amounts list.
function MyMembershipCard({ member, canPay, membershipId }) {
  const [label, tone] = PAYMENT[member.payment_status] || PAYMENT.yet_to_pay;
  const showAmounts = member.amount_paid !== undefined;

  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <Avatar member={member} highlight />
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-bold text-text">
            {member.full_name} (you)
          </p>
          <p className="text-xs capitalize text-text-muted">
            {unitsText(member.quantity)} · {member.membership_status}
          </p>
        </div>
        <Pill tone={tone}>{label}</Pill>
      </div>

      {showAmounts && (
        <>
          <dl className="mt-3 divide-y divide-dashed divide-line">
            <AmountLine label="Amount due" value={member.amount_due} />
            <AmountLine
              label="Paid so far"
              value={member.amount_paid}
              tone="text-green-600"
            />
            <AmountLine
              label="Outstanding balance"
              value={member.outstanding}
            />
          </dl>

          <div className="mt-2">
            <ProgressBar
              confirmed={percentOf(member.amount_paid, member.amount_due)}
              label="Your payment progress"
            />
          </div>
        </>
      )}

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {canPay && (
          <Link
            to={`/member/contributions?membership_id=${membershipId}`}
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
    </Card>
  );
}

// A participant in the group list: full name, units and payment status.
// No phone number is shown here: members only see the group leader's.
function MemberRow({ member, isCreator }) {
  const [label, tone] = PAYMENT[member.payment_status] || PAYMENT.yet_to_pay;
  const inactive = INACTIVE.includes(member.membership_status);
  const showAmounts = member.amount_paid !== undefined;
  const percent = percentOf(member.amount_paid, member.amount_due);

  return (
    <li className={`px-4 py-3.5 ${inactive ? "opacity-60" : ""}`}>
      <div className="flex items-start gap-3">
        <Avatar member={member} highlight={member.is_you} />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="break-words text-sm font-bold text-text">
              {member.full_name}
              {member.is_you && " (you)"}
            </p>
            {isCreator && <Pill tone="brand">Creator</Pill>}
          </div>

          <p className="mt-0.5 text-xs capitalize text-text-muted">
            {unitsText(member.quantity)} · {member.membership_status}
          </p>

          <div className="mt-2">
            <Pill tone={tone}>{label}</Pill>
          </div>

          {showAmounts && (
            <div className="mt-3">
              <ProgressBar
                confirmed={percent}
                label={`${member.full_name} payment progress`}
              />
              <p className="mt-1.5 flex items-center justify-between gap-3 text-xs text-text-muted">
                <span className="whitespace-nowrap tabular-nums">
                  {money(member.amount_paid)} of {money(member.amount_due)}
                </span>
                <span className="font-bold tabular-nums">
                  {Math.round(percent)}%
                </span>
              </p>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

// Small count chips: how many people are paid, partial, yet to pay, and so on.
function MemberSummary({ members }) {
  const counts = members.reduce((acc, member) => {
    const key = PAYMENT[member.payment_status]
      ? member.payment_status
      : "yet_to_pay";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const order = [
    "paid",
    "partially_paid",
    "yet_to_pay",
    "withdrawal_requested",
    "withdrawn",
    "removed",
  ];

  const chips = order.filter((key) => counts[key]);
  if (chips.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2 border-b border-line px-4 py-3">
      {chips.map((key) => (
        <Pill key={key} tone={PAYMENT[key][1]}>
          {counts[key]} {PAYMENT[key][0]}
        </Pill>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Group activity
// Reads data.activity when the API sends it. Two shapes are understood:
//   1. The group leader's events:  { at, message }
//   2. Typed events: { id, type, member_name, is_you, created_at, amount? }
//      with type one of: created, joined, payment, withdrawal_requested,
//      withdrawn (or left), removed.
// The amount of another member's payment is never shown for typed events.
// Until the API sends data.activity, a short list is built from the members'
// current statuses.
// ---------------------------------------------------------------------------
const ACTIVITY_STYLE = {
  created: { icon: Flag, tone: "bg-green-100 text-green-700" },
  joined: { icon: UserPlus, tone: "bg-green-100 text-green-700" },
  payment: { icon: Wallet, tone: "bg-green-100 text-green-700" },
  withdrawal_requested: { icon: Undo2, tone: "bg-purple-100 text-purple-700" },
  withdrawn: { icon: LogOut, tone: "bg-gray-200 text-gray-700" },
  removed: { icon: UserMinus, tone: "bg-red-100 text-red-700" },
  message: { icon: History, tone: "bg-blush text-primary-dark" },
};

const activityType = (item) => {
  if (!item.type) return "message";
  return item.type === "left" ? "withdrawn" : item.type;
};

const activityWhen = (item) => item.created_at ?? item.createdAt ?? item.at;

const activitySentence = (item) => {
  const type = activityType(item);
  const you = Boolean(item.is_you);
  const name = you ? "You" : item.member_name || "A member";

  switch (type) {
    case "created":
      return [name, "created the group"];
    case "joined":
      return [name, "joined the group"];
    case "payment":
      return you && item.amount
        ? [name, `contributed ${money(item.amount)}`]
        : [name, "made a payment"];
    case "withdrawal_requested":
      return [name, "asked to withdraw from the group"];
    case "withdrawn":
      return [name, "left the group"];
    case "removed":
      return [name, you ? "were removed from the group" : "was removed from the group"];
    default:
      return [null, item.message || "Group update"];
  }
};

const activityFromMembers = (members) =>
  members.flatMap((member) => {
    const base = {
      id: `member-${member.id}`,
      member_name: member.full_name,
      is_you: member.is_you,
    };

    if (member.membership_status === "removed") {
      return [{ ...base, type: "removed" }];
    }
    if (member.membership_status === "withdrawn") {
      return [{ ...base, type: "withdrawn" }];
    }
    if (member.payment_status === "withdrawal_requested") {
      return [{ ...base, type: "withdrawal_requested" }];
    }
    return [];
  });

function ActivityCard({ activity, members }) {
  const [expanded, setExpanded] = useState(false);

  const items = useMemo(() => {
    const source =
      Array.isArray(activity) && activity.length > 0
        ? activity
        : activityFromMembers(members);

    return [...source].sort(
      (a, b) =>
        (new Date(activityWhen(b) || 0).getTime() || 0) -
        (new Date(activityWhen(a) || 0).getTime() || 0)
    );
  }, [activity, members]);

  const visible = expanded ? items : items.slice(0, ACTIVITY_PREVIEW);

  return (
    <section>
      <SectionHeader title="Group activity" />
      <Card className="p-4">
        {items.length === 0 ? (
          <p className="py-4 text-center text-sm text-text-muted">
            No activity yet. People joining, paying or leaving this group will
            show up here.
          </p>
        ) : (
          <ul>
            {visible.map((item, index) => {
              const style =
                ACTIVITY_STYLE[activityType(item)] || ACTIVITY_STYLE.message;
              const Icon = style.icon;
              const [name, text] = activitySentence(item);
              const when = whenText(activityWhen(item));
              const isLast = index === visible.length - 1;

              return (
                <li
                  key={item.id ?? `${activityWhen(item)}-${index}`}
                  className={`relative flex gap-3 ${isLast ? "" : "pb-5"}`}
                >
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className="absolute left-4 top-9 bottom-0 -ml-px w-px bg-line"
                    />
                  )}

                  <span
                    className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${style.tone}`}
                  >
                    <Icon size={15} />
                  </span>

                  <div className="min-w-0 flex-1 pt-1">
                    <p className="break-words text-sm text-text">
                      {name && <span className="font-bold">{name} </span>}
                      {text}
                    </p>
                    {when && (
                      <p className="mt-0.5 text-xs text-text-muted">{when}</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {items.length > ACTIVITY_PREVIEW && (
          <button
            type="button"
            onClick={() => setExpanded((open) => !open)}
            aria-expanded={expanded}
            className={`mt-4 w-full ${secondaryButtonClass}`}
          >
            {expanded ? "Show less" : "View all activity"}
            <ChevronDown
              size={16}
              className={`transition-transform ${expanded ? "rotate-180" : ""}`}
            />
          </button>
        )}
      </Card>
    </section>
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
        .filter((m) => !INACTIVE.includes(m.membership_status))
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

  // Marks the group creator in the list.
  const isCreator = (member) =>
    Boolean(member.is_leader) ||
    (Boolean(group.leader_name) && member.full_name === group.leader_name);

  // The leader's number may come from the group, a leader object, or the
  // leader's own entry in the members list. It is the only number shown here.
  const leaderMember = members.find(isCreator);
  const leaderPhone =
    group.leader_phone ||
    group.leader?.phone ||
    data.leader?.phone ||
    data.leader_phone ||
    viewer?.leader_phone ||
    leaderMember?.phone ||
    leaderMember?.user?.phone ||
    "";
  const leaderPicture =
    group.leader_profile_picture_url ||
    group.leader?.profile_picture_url ||
    data.leader?.profile_picture_url ||
    leaderMember?.profile_picture_url ||
    "";
  const leaderName = group.leader_name || group.leader?.full_name || "";

  // Members reach the leader here. The leader does not need a card for themselves.
  const showLeaderContact = Boolean(me) && !viewer.is_leader;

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
            <MyMembershipCard
              member={me}
              canPay={canPay}
              membershipId={data.my_membership_id}
            />
          </section>
        )}

        {showLeaderContact && (
          <section>
            <SectionHeader title="Group leader" />
            <LeaderContactCard
              name={leaderName}
              phone={leaderPhone}
              picture={leaderPicture}
            />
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

        {me && <GroupTerms groupId={group.id} />}

        {viewer.is_leader && (
          <Link to={`/group-leader/groups/${group.id}`} className={`w-full ${primaryButtonClass}`}>
            Manage this group
          </Link>
        )}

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
              <MemberSummary members={members} />
              <ul className="divide-y divide-line">
                {members.map((member) => (
                  <MemberRow
                    key={member.id}
                    member={member}
                    isCreator={isCreator(member)}
                  />
                ))}
              </ul>
            </Card>
          )}
        </section>

        <ActivityCard activity={data.activity} members={members} />
      </div>
    </div>
  );
}