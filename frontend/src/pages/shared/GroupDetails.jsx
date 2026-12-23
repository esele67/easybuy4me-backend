import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, RefreshCw } from "lucide-react";

import memberService from "../../services/memberService";
import ProductThumb from "../../components/ui/ProductThumb";
import UserAvatar from "../../components/common/UserAvatar";
import Skeleton from "../../components/ui/Skeleton";
import ReviewActions from "../../components/groups/ReviewActions";
import GroupActions from "../../components/groups/GroupActions";
import WithdrawalResolution from "../../components/groups/WithdrawalResolution";

const PAYMENT = {
  paid: ["Paid", "bg-green-100 text-green-700"],
  partially_paid: ["Partially paid", "bg-amber-100 text-amber-700"],
  yet_to_pay: ["Yet to pay", "bg-red-100 text-red-700"],
  withdrawal_requested: ["Withdrawal requested", "bg-purple-100 text-purple-700"],
  withdrawn: ["Withdrawn", "bg-gray-100 text-gray-600"],
  removed: ["Removed", "bg-gray-100 text-gray-600"],
};

const REVIEW = {
  pending: "Waiting for the group leader or an admin to review.",
  approved: "Approved after review.",
  rejected: "Rejected. It needs correction before it can be approved.",
};

const money = (value) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(Number(value || 0));

// payment_deadline is a date only (YYYY-MM-DD).
const deadlineText = (value) => {
  if (!value) return "No deadline";
  const [year, month, day] = value.split("-").map(Number);
  const due = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((due - today) / 86400000);
  const date = due.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });

  if (days < 0) return `${date} (passed)`;
  if (days === 0) return `${date} (due today)`;
  return `${date} (${days} day${days === 1 ? "" : "s"} left)`;
};

function Tile({ label, value }) {
  return (
    <div className="rounded-xl border border-line bg-white p-3">
      <p className="text-xs font-semibold text-text-muted">{label}</p>
      <p className="mt-1 break-words text-sm font-extrabold capitalize text-text">{value}</p>
    </div>
  );
}

function MemberRow({ member }) {
  const [label, style] = PAYMENT[member.payment_status] || PAYMENT.yet_to_pay;

  return (
    <li className="rounded-2xl border border-line bg-white p-4">
      <div className="flex items-start gap-3">
        <UserAvatar
          user={member}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blush text-sm font-extrabold text-primary-dark"
        >
          {String(member.full_name || "?").charAt(0).toUpperCase()}
        </UserAvatar>
        <div className="min-w-0 flex-1">
          <p className="break-words font-bold text-text">
            {member.full_name}
            {member.is_you && " (you)"}
          </p>
          <p className="mt-0.5 text-xs capitalize text-text-muted">
            {member.quantity} unit(s), membership {member.membership_status}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${style}`}>{label}</span>
      </div>

      {member.amount_paid !== undefined && (
        <div className="mt-3 grid grid-cols-3 gap-3 border-t border-line pt-3 text-sm">
          {[["Due", member.amount_due], ["Paid", member.amount_paid], ["Outstanding", member.outstanding]].map(
            ([title, value]) => (
              <div key={title}>
                <p className="text-xs text-text-muted">{title}</p>
                <p className="break-words font-extrabold text-text">{money(value)}</p>
              </div>
            )
          )}
        </div>
      )}
    </li>
  );
}

export default function GroupDetails() {
  const { id } = useParams();
  const { pathname } = useLocation();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const back = pathname.startsWith("/admin")
    ? "/admin/groups"
    : pathname.startsWith("/group-leader")
      ? "/group-leader/dashboard"
      : "/member/groups";

  const load = useCallback(async () => {
    setLoading(true);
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
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <Skeleton className="h-96 w-full" />;

  const backLink = (
    <Link to={back} className="inline-flex items-center gap-2 text-sm font-semibold text-text-muted hover:text-primary">
      <ArrowLeft size={18} />
      Back
    </Link>
  );

  if (!data) {
    return (
      <div className="space-y-4">
        {backLink}
        <div className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={19} />
          <p className="flex-1">{error}</p>
          <button type="button" onClick={load} className="font-semibold underline">Try again</button>
        </div>
      </div>
    );
  }

  const { group, summary, review, members, viewer } = data;
  const product = { name: group.product?.name || group.name, image: group.product?.image_url || "" };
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

  return (
    <div className="space-y-6">
      {backLink}

      <section className="space-y-5 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6">
        <div className="flex items-center gap-4">
          <ProductThumb product={product} size="h-20 w-20" />
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-2xl font-extrabold text-text">{product.name}</h1>
            <p className="text-sm text-text-muted">
              {group.name}, led by {group.leader_name || "group leader"}
            </p>
          </div>
          <button
            type="button"
            onClick={load}
            aria-label="Refresh"
            className="rounded-xl bg-primary-dark p-3 text-white hover:opacity-90"
          >
            <RefreshCw size={17} />
          </button>
        </div>

        <div className="rounded-2xl bg-primary-dark p-4 text-white">
          <div className="flex justify-between gap-3 text-sm font-bold">
            <p>{summary.paid_count} of {summary.member_count} members fully paid</p>
            <p>{summary.progress_percent}%</p>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/25">
            <div className="h-full rounded-full bg-white" style={{ width: `${summary.progress_percent}%` }} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <Tile label="Group status" value={group.status} />
          <Tile label="Units reserved" value={`${summary.reserved_quantity} of ${group.target_quantity}`} />
          <Tile label="Members" value={summary.member_count} />
          <Tile label="Not fully paid" value={summary.unpaid_count} />
          <Tile label="Payment deadline" value={deadlineText(group.payment_deadline)} />
          <Tile label="Review" value={review?.status || "Not started"} />
          {totals && <Tile label="Confirmed paid" value={money(totals.paid)} />}
          {totals && <Tile label="Outstanding" value={money(totals.outstanding)} />}
        </div>

        {review && (
          <p className="rounded-xl bg-blush p-3 text-sm font-semibold text-primary-dark">
            {REVIEW[review.status]}
            {review.note && ` Note: ${review.note}`}
          </p>
        )}
      </section>

      <GroupActions data={data} onDone={load} />

      {viewer.is_leader && <WithdrawalResolution groupId={group.id} onDone={load} />}

      <ReviewActions
        groupId={group.id}
        actions={data.actions}
        history={data.history}
        onDone={load}
      />

      <section className="space-y-3 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6">
        <h2 className="text-xl font-extrabold text-text">Group members</h2>
        {members.length === 0 ? (
          <p className="text-sm text-text-muted">No one has joined this group yet.</p>
        ) : (
          <ul className="space-y-3">
            {members.map((member) => (
              <MemberRow key={member.id} member={member} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}