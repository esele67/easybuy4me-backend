
import DashboardOverview from "../../components/common/DashboardOverview";

export default function GroupLeaderDashboard() {
  return (
    <DashboardOverview
      title="Group Leader Dashboard"
      description="Manage your purchasing groups and monitor member contributions."
      stats={[
        { label: "My Groups", value: "—", description: "Groups you manage" },
        { label: "Total Members", value: "—", description: "Across your groups" },
        { label: "Contributions", value: "—", description: "Member contributions" },
        { label: "Pending Orders", value: "—", description: "Orders awaiting action" },
      ]}
    />
  );
}
