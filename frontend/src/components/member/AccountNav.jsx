import { NavLink } from "react-router-dom";

import { useAuth } from "../../context/AuthContext";
import { canManageBank } from "../../utils/account";

const tabClass = ({ isActive }) =>
  `flex h-10 flex-1 items-center justify-center whitespace-nowrap rounded-full px-3 text-sm font-bold transition ${
    isActive ? "bg-primary-dark text-white shadow-sm" : "text-primary-dark"
  }`;

export default function AccountNav() {
  const { user } = useAuth();

  const tabs = [
    ["/account/profile", "Profile"],
    ...(canManageBank(user) ? [["/account/bank", "Bank"]] : []),
    ["/account/security", "Security"],
  ];

  return (
    <nav
      aria-label="Account sections"
      className="mb-5 flex gap-1 rounded-full bg-cream p-1"
    >
      {tabs.map(([to, label]) => (
        <NavLink key={to} to={to} className={tabClass}>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}