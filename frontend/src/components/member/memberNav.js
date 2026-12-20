// components/member/memberNav.js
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

// Bottom tabs (phones) and main sidebar links (desktop).
// "Me" opens your existing /member/more screen.
export const MEMBER_TABS = [
  {
    key: "home",
    label: "Home",
    long: "Dashboard",
    to: "/member/dashboard",
    match: ["/member/dashboard"],
    icon: Home,
  },
  {
    key: "shop",
    label: "Shop",
    long: "Browse products",
    to: "/member/browse",
    match: ["/member/browse", "/member/products"],
    icon: ShoppingBag,
  },
  {
    key: "groups",
    label: "Groups",
    long: "My purchases",
    to: "/member/groups",
    match: ["/member/groups"],
    icon: Users,
  },
  {
    key: "wallet",
    label: "Wallet",
    long: "Payments",
    to: "/member/contributions",
    match: ["/member/contributions"],
    icon: Wallet,
  },
  {
    key: "me",
    label: "Me",
    to: "/member/more",
    match: [
      "/member/more",
      "/member/orders",
      "/member/deliveries",
      "/member/withdrawals",
      "/member/notifications",
      "/account",
    ],
    icon: User,
  },
];

export const SIDEBAR_SECONDARY = [
  { label: "Orders", to: "/member/orders", match: ["/member/orders"], icon: FileText },
  { label: "Deliveries", to: "/member/deliveries", match: ["/member/deliveries"], icon: Truck },
  { label: "Withdrawals", to: "/member/withdrawals", match: ["/member/withdrawals"], icon: Undo2 },
  {
    label: "Notifications",
    to: "/member/notifications",
    match: ["/member/notifications"],
    icon: Bell,
    badge: true,
  },
];

export function matchesPath(pathname, match = []) {
  return match.some(
    (base) => pathname === base || pathname.startsWith(`${base}/`)
  );
}

// Screens that are a tab's main page: big title (or logo on Home), no back.
const ROOTS = {
  "/member/dashboard": { title: "Home", home: true },
  "/member/browse": { title: "Shop" },
  "/member/groups": { title: "My purchases" },
  "/member/contributions": { title: "Payments" },
  "/member/more": { title: "Me" },
};

// Screens opened from another screen: back arrow + title.
// [path prefix, title, where "back" goes when there is no history]
const INNER = [
  ["/member/notifications", "Notifications", "/member/more"],
  ["/member/orders", "My orders", "/member/more"],
  ["/member/deliveries", "Deliveries", "/member/more"],
  ["/member/withdrawals", "Withdrawals", "/member/more"],
  ["/member/products", "Product", "/member/browse"],
  ["/member/groups", "Group", "/member/groups"],
  ["/account", "My account", "/member/more"],
];

export function getRouteMeta(pathname) {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

  const root = ROOTS[path];
  if (root) {
    return {
      title: root.title,
      root: true,
      home: Boolean(root.home),
      fallback: "/member/dashboard",
    };
  }

  const inner = INNER.find(([base]) => matchesPath(path, [base]));

  return {
    title: inner?.[1] || "",
    root: false,
    home: false,
    fallback: inner?.[2] || "/member/dashboard",
  };
}