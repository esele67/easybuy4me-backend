
import DashboardOverview from "../../components/common/DashboardOverview";

export default function MemberDashboard() {
  return (
    <DashboardOverview
      title="My Dashboard"
      description="Welcome to EasyBuy4Me. Track your groups, contributions and orders."
      stats={[
        { label: "My Groups", value: "—", description: "Groups you have joined" },
        { label: "Contributions", value: "—", description: "Your contributions" },
        { label: "My Orders", value: "—", description: "Your purchase orders" },
        { label: "Deliveries", value: "—", description: "Your deliveries" },
      ]}
    />
  );
}
