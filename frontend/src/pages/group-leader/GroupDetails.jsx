import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  History,
  Package,
  Phone,
  Undo2,
  Users,
  Wallet,
} from "lucide-react";

import memberService from "../../services/memberService";
import groupLeaderService from "../../services/groupLeaderService";
import { useToast } from "../../context/ToastContext";
import { useAuth } from "../../context/AuthContext";
import useLoad from "../../components/group-leader/useLoad";
import GroupTerms from "../../components/group-leader/GroupTerms";
import MemberGroupDetails from "../member/MemberGroupDetails";
import ReviewActions from "../../components/groups/ReviewActions";
import GroupActions from "../../components/groups/GroupActions";
import WithdrawalResolution from "../../components/groups/WithdrawalResolution";
import Skeleton from "../../components/ui/Skeleton";
import UserAvatar from "../../components/common/UserAvatar";
import {
  Card,
  EmptyState,
  ErrorBanner,
  PageHeading,
  Pill,
  ProgressBar,
  RowGroup,
  StatusPill,
} from "../../components/member/ui";
import { Chip, ChipRow, primaryButtonClass, secondaryButtonClass } from "../../components/member/controls";
import { formatDate, money, titleCase } from "../../utils/memberFormat";

const TABS = [
  ["overview", "Overview"],
  ["members", "Members"],
  ["payments", "Payments"],
  ["withdrawals", "Withdrawals"],
  ["orders", "Orders"],
  ["terms", "Terms"],
  ["activity", "Activity"],
];

// The back link inside the page is for desktop only. On phones the app bar
// already has a back button.
const BACK_LINK =
  "hidden items-center gap-2 text-sm font-semibold text-text-muted lg:inline-flex";

const percent = (value, total) =>
  Number(total) > 0 ? Math.min(100, (Number(value) / Number(total)) * 100) : 0;

// The places a phone number may arrive from the server.
const phoneOf = (member) =>
  member.phone ||
  member.phone_number ||
  member.user?.phone ||
  member.member?.phone ||
  member.groupMember?.user?.phone ||
  "";

// True when the server sent a phone field at all (even an empty one).
const phoneFieldSent = (member) =>
  "phone" in member ||
  "phone_number" in member ||
  "phone" in (member.user || {}) ||
  "phone" in (member.member || {}) ||
  "phone" in (member.groupMember?.user || {});

// Keeps digits and a leading + so the phone dialler accepts the number.
const dialHref = (phone) => `tel:${String(phone).replace(/[^\d+]/g, "")}`;

function Facts({ rows }) {
  return (
    <Card className="overflow-hidden">
      <dl className="divide-y divide-line">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 px-4 py-3">
            <dt className="text-sm text-text-muted">{label}</dt>
            <dd className="text-right text-sm font-bold text-text">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

// Loads one tab's list and handles its loading, error and empty states.
function View({ groupId, view, icon, empty, children }) {
  const { data, error, loading, reload } = useLoad(
    () => groupLeaderService.getGroup(groupId, view),
    `${groupId}:${view}`
  );
  if (loading) return <Skeleton className="h-48 w-full rounded-2xl" />;
  if (!data) return <ErrorBanner message={error} onRetry={reload} />;
  if (data.length === 0) return <EmptyState icon={icon} title={empty} message="It will appear here." />;
  return children(data);
}

// A member's phone number with a call button that opens the dialler.
// The row always shows, so it is clear when the number is missing.
function MemberPhone({ member }) {
  const phone = phoneOf(member);

  if (!phone) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-text-muted">
        <Phone size={13} className="shrink-0" />
        {phoneFieldSent(member)
          ? "No phone number on file"
          : "Phone number not available yet"}
      </p>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="min-w-0 truncate text-sm font-semibold text-text">{phone}</span>
      <a
        href={dialHref(phone)}
        aria-label={`Call ${member.full_name}`}
        title={`Call ${member.full_name}`}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blush text-primary-dark transition active:scale-90"
      >
        <Phone size={16} />
      </a>
    </div>
  );
}

// The leader is a buyer too: this is where they pay for their own place, through
// the same Paystack payment page every member uses.
function YourPayment({ me, group }) {
  const { user } = useAuth();
  const base = user?.role === "group_leader" ? "/group-leader" : "/member";
  const money_ = me.money;
  const owing = Number(money_.outstanding) > 0;
  const canPay = owing && group.status === "open" && me.status === "active";

  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-extrabold text-text">Your own place</p>
          <p className="text-xs text-text-muted">
            You are a member of this group and pay for {me.quantity} unit(s) like everyone else.
          </p>
        </div>
        <Pill tone={owing ? "amber" : "green"}>{owing ? "Payment due" : "Paid"}</Pill>
      </div>
      <ProgressBar
        confirmed={percent(money_.net_confirmed, money_.amount_due)}
        pending={percent(money_.pending_payments, money_.amount_due)}
        label="Your payments"
      />
      <p className="text-xs text-text-muted">
        {money(money_.net_confirmed)} confirmed of {money(money_.amount_due)}
        {Number(money_.pending_payments) > 0 && ` · ${money(money_.pending_payments)} awaiting confirmation`}
      </p>
      {canPay && (
        <Link to={`${base}/contributions?membership_id=${me.membership_id}`} className={`w-full ${primaryButtonClass}`}>
          <Wallet size={17} />
          Pay my share
        </Link>
      )}
    </Card>
  );
}

function Invite({ groupId, withdrawalId }) {
  const { showToast } = useToast();
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    const value = contact.trim();
    try {
      const response = await groupLeaderService.invite(
        groupId,
        withdrawalId,
        value.includes("@") ? { email: value } : { phone: value }
      );
      showToast(response.message, "success");
      setContact("");
    } catch (error) {
      showToast(error.response?.data?.message || "Unable to send the invitation.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-3 flex gap-2">
      <input
        required
        value={contact}
        onChange={(event) => setContact(event.target.value)}
        placeholder="Member's email or phone"
        aria-label="Invite a replacement by email or phone"
        className="min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-sm text-text"
      />
      <button type="submit" disabled={busy} className={`${secondaryButtonClass} !h-11 !px-4`}>
        Invite
      </button>
    </form>
  );
}

function LeaderGroup({ id, overview, details, onChanged }) {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([key]) => key === params.get("tab")) ? params.get("tab") : "overview";
  const refresh = onChanged;
  const data = overview;

  const { group, actions, me } = data;
  const { money: totals } = group;

  // Until Admin sets the price and approves, there is nothing to run yet.
  if (group.approval_status !== "approved") {
    const declined = group.approval_status === "rejected";
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link to="/group-leader/groups" className={BACK_LINK}>
          <ArrowLeft size={18} />
          My groups
        </Link>
        <div className="flex items-start justify-between gap-3">
          <PageHeading title={group.name} subtitle={group.product?.name} />
          <Pill tone={declined ? "red" : "amber"}>{declined ? "Declined" : "Awaiting approval"}</Pill>
        </div>
        <Card className="space-y-2 p-4">
          <p className="text-sm font-bold text-text">
            {declined ? "Admin declined this request." : "Admin is reviewing your request."}
          </p>
          <p className="text-sm text-text-muted">
            {declined
              ? group.approval_note || "No reason was given."
              : "Admin will set this group's price and approve it. Members can join once it is approved, and you will be added as the first member so you can make your own payment."}
          </p>
        </Card>
        <Facts
          rows={[
            ["Product", group.product?.name || "-"],
            ["Target members (including you)", group.target_quantity],
            ["Payment deadline", group.payment_deadline ? formatDate(group.payment_deadline) : "None"],
          ]}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to="/group-leader/groups" className={BACK_LINK}>
        <ArrowLeft size={18} />
        My groups
      </Link>
      <div className="flex items-start justify-between gap-3">
        <PageHeading title={group.name} subtitle={group.product?.name} />
        <StatusPill status={group.status} />
      </div>

      <ChipRow label="Group sections">
        {TABS.map(([key, label]) => (
          <Chip key={key} active={tab === key} onClick={() => setParams({ tab: key }, { replace: true })}>
            {label}
          </Chip>
        ))}
      </ChipRow>

      {tab === "overview" && (
        <>
          {actions.map((action) => (
            <p key={action.type + action.message} className="rounded-xl bg-blush p-3 text-sm font-semibold text-primary-dark">
              {action.message}
            </p>
          ))}
          {me && <YourPayment me={me} group={group} />}
          <Card className="space-y-2 p-4">
            <p className="text-sm font-bold text-text">
              {group.reserved_quantity} of {group.target_quantity} units taken
            </p>
            <ProgressBar confirmed={percent(group.reserved_quantity, group.target_quantity)} label="Units taken" />
          </Card>
          <Facts
            rows={[
              ["Group price", money(group.group_price)],
              ["Expected group value", money(group.target_value)],
              ["Members", group.member_count],
              ["Payment deadline", group.payment_deadline ? formatDate(group.payment_deadline) : "None"],
              ["Review", titleCase(group.review_status || "Not started")],
            ]}
          />
          {details && (
            <>
              <GroupActions data={details} onDone={refresh} />
              <ReviewActions groupId={details.group.id} actions={details.actions} history={details.history} onDone={refresh} />
            </>
          )}
        </>
      )}

      {tab === "members" && (
        <View groupId={id} view="members" icon={Users} empty="No members yet">
          {(members) => (
            <RowGroup>
              {members.map((member) => (
                <div
                  key={member.id}
                  className="-mx-4 space-y-2 border-b border-line/70 px-4 py-3.5 last:border-b-0"
                >
                  <div className="flex items-center gap-3">
                    <UserAvatar
                      user={member}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blush text-sm font-extrabold text-primary-dark"
                    >
                      {String(member.full_name || "?").charAt(0).toUpperCase()}
                    </UserAvatar>
                    <p className="min-w-0 flex-1 break-words text-sm font-bold text-text">{member.full_name}</p>
                    <StatusPill status={member.status} />
                  </div>

                  <MemberPhone member={member} />

                  <p className="text-xs text-text-muted">
                    {member.quantity} unit(s) · {money(member.money.net_confirmed)} paid · {money(member.money.outstanding)} outstanding
                    {Number(member.money.pending_payments) > 0 && ` · ${money(member.money.pending_payments)} pending`}
                  </p>
                  <ProgressBar confirmed={percent(member.money.net_confirmed, member.money.amount_due)} label={`${member.full_name} payments`} />
                </div>
              ))}
            </RowGroup>
          )}
        </View>
      )}

      {tab === "payments" && (
        <>
          {me && <YourPayment me={me} group={group} />}
          <Facts
            rows={[
              ["Amount due", money(totals.amount_due)],
              ["Confirmed payments", money(totals.confirmed_payments)],
              ["Pending payments", money(totals.pending_payments)],
              ["Rejected or failed", money(totals.rejected_payments)],
              ["Outstanding", money(totals.outstanding)],
              ["Refunds pending", money(totals.refunds_pending)],
              ["Refunds paid", money(totals.refunds_paid)],
              ["Net confirmed", money(totals.net_confirmed)],
            ]}
          />
          <p className="text-xs text-text-muted">
            Only payments Paystack or an admin has confirmed count as received. You cannot change them.
          </p>
        </>
      )}

      {tab === "withdrawals" && (
        <>
          <View groupId={id} view="withdrawals" icon={Undo2} empty="No withdrawal requests">
            {(list) =>
              list.map((w) => (
                <Card key={w.id} className="p-4">
                  <div className="flex justify-between gap-3">
                    <p className="text-sm font-bold text-text">{w.member_name}</p>
                    <Pill tone={w.status === "completed" ? "green" : w.status === "rejected" ? "red" : "amber"}>
                      {titleCase(w.status.replaceAll("_", " "))}
                    </Pill>
                  </div>
                  {w.reason && <p className="mt-1 text-sm text-text-muted">{w.reason}</p>}
                  <p className="mt-2 text-xs text-text-muted">
                    Asked {formatDate(w.requested_at)}
                    {w.approved_at && ` · approved ${formatDate(w.approved_at)}`}
                    {w.replacement_deadline && ` · replace by ${formatDate(w.replacement_deadline)}`}
                    {w.refund_status !== "none" && ` · refund ${w.refund_status}`}
                    {w.replacement_name && ` · replaced by ${w.replacement_name}`}
                    {w.resolution && ` · report ${w.resolution.status.replaceAll("_", " ")}`}
                  </p>
                  {w.status === "awaiting_replacement" && group.status === "open" && (
                    <Invite groupId={id} withdrawalId={w.id} />
                  )}
                </Card>
              ))
            }
          </View>
          {details && <WithdrawalResolution groupId={details.group.id} onDone={refresh} />}
        </>
      )}

      {tab === "orders" && (
        <View groupId={id} view="orders" icon={Package} empty="No orders yet">
          {(orders) => (
            <RowGroup>
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="-mx-4 flex justify-between gap-3 border-b border-line/70 px-4 py-3.5 last:border-b-0"
                >
                  <div>
                    <p className="text-sm font-bold text-text">{order.member_name || "Group order"}</p>
                    <p className="text-xs text-text-muted">
                      {order.reference} · {order.quantity} unit(s) · {money(order.total)}
                      {order.method && ` · ${titleCase(order.method)}`}
                    </p>
                  </div>
                  <StatusPill status={order.status} />
                </div>
              ))}
            </RowGroup>
          )}
        </View>
      )}

      {tab === "terms" && <GroupTerms groupId={id} />}

      {tab === "activity" && (
        <View groupId={id} view="activity" icon={History} empty="No activity yet">
          {(events) => (
            <RowGroup>
              {events.map((event, index) => (
                <div
                  key={`${event.at}-${index}`}
                  className="-mx-4 border-b border-line/70 px-4 py-3.5 last:border-b-0"
                >
                  <p className="text-sm text-text">{event.message}</p>
                  <p className="text-xs text-text-muted">{formatDate(event.at)}</p>
                </div>
              ))}
            </RowGroup>
          )}
        </View>
      )}
    </div>
  );
}

// The leader of a group manages it; anyone else gets the ordinary member view.
export default function LeaderGroupDetails() {
  const { id } = useParams();
  const [state, setState] = useState({ mode: "loading" });

  const load = useCallback(async () => {
    try {
      const overview = (await groupLeaderService.getGroup(id)).data;
      let details = null;

      // The member-style details (actions, review, withdrawal reports) exist once the group is approved.
      if (overview.group.approval_status === "approved") {
        try {
          details = (await memberService.getGroupDetails(id)).data;
        } catch {
          details = null;
        }
      }
      setState({ mode: "leader", overview, details });
    } catch (error) {
      const status = error.response?.status;
      setState(
        status === 403 || status === 404
          ? { mode: "member" }
          : {
              mode: "error",
              message: error.response?.data?.message || "Unable to load this group.",
            }
      );
    }
  }, [id]);

  useEffect(() => {
    setState({ mode: "loading" });
    load();
  }, [load]);

  if (state.mode === "loading") return <Skeleton className="h-72 w-full rounded-2xl" />;
  if (state.mode === "error") return <ErrorBanner message={state.message} onRetry={load} />;
  if (state.mode === "member") return <MemberGroupDetails key={id} id={id} />;

  return <LeaderGroup key={id} id={id} overview={state.overview} details={state.details} onChanged={load} />;
}