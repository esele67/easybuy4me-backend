// layouts/MemberLayout.jsx
import { useEffect, useLayoutEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";

import MemberHeader from "../components/member/MemberHeader.jsx";
import {
  BottomNav,
  MemberSidebar,
} from "../components/member/MemberNav.jsx";
import { ConnectionBanner } from "../components/member/PwaBanners.jsx";
import useMemberNotifications from "../hooks/useMemberNotifications.js";
import { applyTheme, clearTheme, readTheme } from "../hooks/useTheme.js";

export default function MemberLayout() {
  const { pathname } = useLocation();
  const { unread } = useMemberNotifications({ poll: true });

  // Dark mode only applies while inside the member app.
  useLayoutEffect(() => {
    applyTheme(readTheme());
    return clearTheme;
  }, []);

  // Every screen opens at the top, like a native app.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-dvh bg-page">
      <MemberSidebar unread={unread} />

      <div className="flex min-h-dvh min-w-0 flex-col lg:pl-64">
        <MemberHeader unread={unread} />
        <ConnectionBanner />

        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 md:max-w-4xl lg:max-w-[1400px] lg:px-9 lg:pb-10 lg:pt-2">
          <Outlet context={{ unread }} />
        </main>
      </div>

      <BottomNav unread={unread} />
    </div>
  );
}