import { Link, useOutletContext } from "react-router-dom";
import {
  Bell,
  ChevronRight,
  FileText,
  Landmark,
  ShieldCheck,
  Truck,
  Undo2,
  UserRound,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import LogoutButton from "../../components/common/LogoutButton";
import UserAvatar from "../../components/common/UserAvatar";
import { InstallCard } from "../../components/member/PwaBanners";
import {
  IconTile,
  ListRow,
  Pill,
  RowGroup,
} from "../../components/member/ui";
import { canManageBank, normalizeRole } from "../../utils/account";

function GroupLabel({ children }) {
  return (
    <h2 className="mb-2 mt-6 px-1 text-xs font-extrabold uppercase tracking-wider text-text-muted">
      {children}
    </h2>
  );
}

export default function More() {
  const { user } = useAuth();
  const { unread = 0 } = useOutletContext() || {};
  const initial = user?.full_name?.trim()?.charAt(0)?.toUpperCase() || "U";

  // Group leaders keep their orders, deliveries and withdrawals under their own area.
  const isLeader = normalizeRole(user?.role) === "group_leader";
  const base = isLeader ? "/group-leader" : "/member";

  return (
    <div className="mx-auto w-full max-w-xl">
      <Link
        to="/account/profile"
        className="flex items-center gap-4 rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.05)] transition active:bg-black/5"
      >
        <UserAvatar user={user} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary-dark text-xl font-extrabold text-white">
          {initial}
        </UserAvatar>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-extrabold text-text">
            {user?.full_name || (isLeader ? "Group leader" : "Member")}
          </p>
          <p className="truncate text-sm text-text-muted">{user?.email}</p>
          <p className="mt-0.5 text-xs font-bold text-primary-dark">
            View and edit profile
          </p>
        </div>
        <ChevronRight size={20} className="shrink-0 text-text-muted" />
      </Link>

      <GroupLabel>Activity</GroupLabel>
      <RowGroup>
        <ListRow
          to={`${base}/notifications`}
          leading={<IconTile icon={Bell} />}
          title="Notifications"
          subtitle="Updates about your groups"
          trailing={
            unread > 0 ? (
              <Pill tone="brand">{unread > 9 ? "9+" : unread} new</Pill>
            ) : null
          }
        />
        <ListRow
          to={`${base}/orders`}
          leading={<IconTile icon={FileText} />}
          title="Orders"
          subtitle="Your placed orders"
        />
        <ListRow
          to={`${base}/deliveries`}
          leading={<IconTile icon={Truck} />}
          title="Deliveries"
          subtitle="Track and choose delivery"
        />
        <ListRow
          to={`${base}/withdrawals`}
          leading={<IconTile icon={Undo2} />}
          title="Withdrawals and refunds"
          subtitle="Leave a group, follow a refund"
        />
      </RowGroup>

      <GroupLabel>Account</GroupLabel>
      <RowGroup>
        <ListRow
          to="/account/profile"
          leading={<IconTile icon={UserRound} />}
          title="My profile"
          subtitle="Name and phone number"
        />
        {canManageBank(user) && (
          <ListRow
            to="/account/bank"
            leading={<IconTile icon={Landmark} />}
            title="Bank details"
            subtitle="Where your refunds are paid"
          />
        )}
        <ListRow
          to="/account/security"
          leading={<IconTile icon={ShieldCheck} />}
          title="Security"
          subtitle="Password and sign-in methods"
        />
      </RowGroup>

      <InstallCard />

      <div className="mt-6">
        <LogoutButton className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-white text-sm font-bold text-primary-dark shadow-[0_1px_2px_rgba(0,0,0,0.05)] transition active:bg-black/5" />
      </div>

      <p className="mt-6 text-center text-xs text-text-muted">
        EasyBuy4Me · Buy together. Save more.
      </p>
    </div>
  );
}