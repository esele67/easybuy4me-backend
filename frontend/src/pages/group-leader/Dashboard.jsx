import LedGroups from "../../components/groups/LedGroups";

export default function GroupLeaderDashboard() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-text sm:text-3xl">Dashboard</h1>
        <p className="mt-1 text-sm text-text-muted">
          Open a group to check its members and payments.
        </p>
      </div>
      <LedGroups basePath="/group-leader/groups" />
    </div>
  );
}