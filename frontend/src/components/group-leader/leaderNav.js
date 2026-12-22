import {
  Bell,
  FileText,
  Home,
  ShoppingBag,
  Truck,
  Undo2,
  User,
  Users,
  Wallet,
} from "lucide-react";

import { matchesPath } from "../member/memberNav";

// Same five tabs as the member app. `own` is "/group-leader" for a leader
// account, "/member" for a member who leads a group (their payments and
// orders live on the member pages).
export const buildLeaderTabs = (own = "/group-leader") => [
  {
    key: "home",
    label: "Home",
    long: "Dashboard",
    to: "/group-leader/dashboard",
    match: ["/group-leader/dashboard"],
    icon: Home,
  },
  {
    key: "browse",
    label: "Browse",
    long: "Browse products",
    to: "/group-leader/browse",
    match: [
      "/group-leader/browse",
      "/group-leader/products",
      "/group-leader/create",
    ],
    icon: ShoppingBag,
  },
  {
    key: "groups",
    label: "Groups",
    long: "My groups",
    to: "/group-leader/groups",
    match: ["/group-leader/groups"],
    icon: Users,
  },
  {
    key: "wallet",
    label: "Wallet",
    long: "Payments",
    to: `${own}/contributions`,
    match: [`${own}/contributions`],
    icon: Wallet,
  },
  {
    key: "me",
    label: "Me",
    to: `${own}/more`,
    match: [
      `${own}/more`,
      `${own}/orders`,
      `${own}/deliveries`,
      `${own}/withdrawals`,
      `${own}/notifications`,
      "/account",
    ],
    icon: User,
  },
];

// Desktop sidebar only. On phones these live inside the Me tab.
export const buildLeaderSecondary = (own = "/group-leader") => [
  { label: "Orders", to: `${own}/orders`, match: [`${own}/orders`], icon: FileText },
  { label: "Deliveries", to: `${own}/deliveries`, match: [`${own}/deliveries`], icon: Truck },
  { label: "Withdrawals", to: `${own}/withdrawals`, match: [`${own}/withdrawals`], icon: Undo2 },
  {
    label: "Notifications",
    to: `${own}/notifications`,
    match: [`${own}/notifications`],
    icon: Bell,
    badge: true,
  },
];

// Tells the app bar what to show: logo on Home, a large title on the other
// main tabs, or a back arrow and title on every deeper page.
export function getLeaderRouteMeta(pathname, own = "/group-leader") {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

  const roots = {
    "/group-leader/dashboard": { title: "Home", home: true },
    "/group-leader/browse": { title: "Browse" },
    "/group-leader/groups": { title: "My groups" },
    [`${own}/contributions`]: { title: "Payments" },
    [`${own}/more`]: { title: "Me" },
  };

  const root = roots[path];
  if (root) {
    return {
      title: root.title,
      root: true,
      home: Boolean(root.home),
      fallback: "/group-leader/dashboard",
    };
  }

  // [path prefix, title, where "back" goes when there is no history]
  const inner = [
    [`${own}/notifications`, "Notifications", `${own}/more`],
    [`${own}/orders`, "My orders", `${own}/more`],
    [`${own}/deliveries`, "Deliveries", `${own}/more`],
    [`${own}/withdrawals`, "Withdrawals", `${own}/more`],
    ["/group-leader/products", "Product", "/group-leader/browse"],
    ["/group-leader/create", "New group", "/group-leader/browse"],
    ["/group-leader/groups", "Group", "/group-leader/groups"],
    ["/account", "My account", `${own}/more`],
  ];

  const hit = inner.find(([base]) => matchesPath(path, [base]));

  return {
    title: hit?.[1] || "",
    root: false,
    home: false,
    fallback: hit?.[2] || "/group-leader/dashboard",
  };
}