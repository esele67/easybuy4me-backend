import { NavLink } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { canManageBank } from "../../utils/account";

const tabClass = ({ isActive }) =>
  `whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-bold transition ${
    isActive
      ? "bg-primary-dark text-white shadow-sm"
      : "text-primary-dark hover:bg-white/70"
  }`;

export default function AccountTabs() {
  const { user } = useAuth();

  const tabs = [
    ["/account/profile", "My Profile"],
    ...(canManageBank(user) ? [["/account/bank", "Bank Details"]] : []),
    ["/account/security", "Account Security"],
  ];

  return (
    <nav
      aria-label="Account sections"
      className="flex gap-1 overflow-x-auto rounded-2xl bg-[#f3e8e1] p-1"
    >
      {tabs.map(([to, label]) => (
        <NavLink key={to} to={to} className={tabClass}>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}