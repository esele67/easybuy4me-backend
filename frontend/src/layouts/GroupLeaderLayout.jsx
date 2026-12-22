// Same app shell as the Member layout, with the Group Leader's destinations.
import { useEffect, useLayoutEffect, useMemo } from "react";
import { Outlet, useLocation } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import LeaderHeader from "../components/group-leader/LeaderHeader.jsx";
import {
  buildLeaderSecondary,
  buildLeaderTabs,
} from "../components/group-leader/leaderNav.js";
import {
  BottomNav,
  MemberSidebar,
} from "../components/member/MemberNavigation.jsx";
import { ConnectionBanner } from "../components/member/PwaBanners.jsx";
import useMemberNotifications from "../hooks/useMemberNotifications.js";
import { applyTheme, clearTheme, readTheme } from "../hooks/useTheme.js";
import { rememberRole } from "../hooks/useAuthTheme.js";

export default function GroupLeaderLayout() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { unread } = useMemberNotifications({ poll: true });

  // A leader account stays in this area; a member who leads a group uses the
  // member pages for their own shopping, payments and orders.
  const isLeaderRole = user?.role === "group_leader";
  const own = isLeaderRole ? "/group-leader" : "/member";

  const tabs = useMemo(() => buildLeaderTabs(own), [own]);
  const secondary = useMemo(() => buildLeaderSecondary(own), [own]);

  useLayoutEffect(() => {
    applyTheme(readTheme());
    rememberRole({ role: "member" });
    return clearTheme;
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-dvh overflow-x-clip bg-page">
      <MemberSidebar
        unread={unread}
        tabs={tabs}
        secondary={secondary}
        roleLabel="Group leader"
      />

      <div className="flex min-h-dvh min-w-0 flex-col lg:pl-64">
        <LeaderHeader unread={unread} own={own} />
        <ConnectionBanner />

        <main className="mx-auto w-full min-w-0 max-w-3xl flex-1 px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 md:max-w-4xl lg:max-w-[1200px] lg:px-9 lg:pb-10 lg:pt-2">
          <Outlet context={{ unread }} />
        </main>
      </div>

      <BottomNav unread={unread} tabs={tabs} />
    </div>
  );
}