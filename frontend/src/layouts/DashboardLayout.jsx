import { useCallback, useState } from "react";
import { Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Sidebar from "../components/common/Sidebar";
import DashboardHeader from "../components/common/DashboardHeader";

export default function DashboardLayout() {
  const { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);

  return (
    <div className="min-h-dvh bg-page">
      <Sidebar user={user} open={sidebarOpen} onClose={closeSidebar} />

      <div className="flex min-h-dvh min-w-0 flex-col lg:pl-64">
        <DashboardHeader onMenuClick={() => setSidebarOpen(true)} />

        <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 sm:p-6 lg:px-9 lg:py-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}