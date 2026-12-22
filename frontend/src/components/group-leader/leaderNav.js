import {
  Bell,
  FileText,
  Home,
  Store,
  Truck,
  Undo2,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";

// `own` is "/group-leader" for a leader account, "/member" for a member who
// leads a group (their payments and orders live on the member pages).
export const buildLeaderTabs = (own = "/group-leader") => [
  {
    key: "home",
    label: "Home",
    long: "Dashboard",
    to: "/group-leader/dashboard",
    icon: Home,
    match: ["/group-leader/dashboard"],
  },
  {
    key: "browse",
    label: "Browse",
    long: "Browse products",
    to: "/group-leader/browse",
    icon: Store,
    match: [
      "/group-leader/browse",
      "/group-leader/products",
      "/group-leader/create",
    ],
  },
  {
    key: "groups",
    label: "Groups",
    long: "My groups",
    to: "/group-leader/groups",
    icon: Users,
    match: ["/group-leader/groups"],
  },
  {
    key: "payments",
    label: "Payments",
    long: "My contributions",
    to: `${own}/contributions`,
    icon: Wallet,
    match: [`${own}/contributions`],
  },
  {
    key: "me",
    label: "Me",
    to: `${own}/more`,
    icon: UserRound,
    match: [
      `${own}/more`,
      `${own}/notifications`,
      `${own}/orders`,
      `${own}/deliveries`,
      `${own}/withdrawals`,
      "/account",
    ],
  },
];

// Desktop sidebar only. On phones these live inside the Me tab.
export const buildLeaderSecondary = (own = "/group-leader") => [
  {
    label: "Notifications",
    to: `${own}/notifications`,
    icon: Bell,
    match: [`${own}/notifications`],
    badge: true,
  },
  { label: "Orders", to: `${own}/orders`, icon: FileText, match: [`${own}/orders`] },
  { label: "Deliveries", to: `${own}/deliveries`, icon: Truck, match: [`${own}/deliveries`] },
  { label: "Withdrawals", to: `${own}/withdrawals`, icon: Undo2, match: [`${own}/withdrawals`] },
];

// Tells the app bar what to show: a title on the five main tabs, or a back
// button and title on every deeper page.
export function getLeaderRouteMeta(pathname, own = "/group-leader") {
  const clean = pathname.replace(/\/+$/, "") || "/";

  const roots = {
    "/group-leader/dashboard": "Home",
    "/group-leader/browse": "Browse products",
    "/group-leader/groups": "My groups",
    [`${own}/contributions`]: "Payments",
    [`${own}/more`]: "Me",
  };

  if (roots[clean]) {
    return {
      title: roots[clean],
      root: true,
      home: clean === "/group-leader/dashboard",
    };
  }

  const details = [
    ["/group-leader/products/", "Product details", "/group-leader/browse"],
    ["/group-leader/groups/", "Group details", "/group-leader/groups"],
    ["/group-leader/create", "Create group", "/group-leader/browse"],
    [`${own}/notifications`, "Notifications", `${own}/more`],
    [`${own}/orders`, "Orders", `${own}/more`],
    [`${own}/deliveries`, "Deliveries", `${own}/more`],
    [`${own}/withdrawals`, "Withdrawals", `${own}/more`],
    ["/account/profile", "My profile", `${own}/more`],
    ["/account/bank", "Bank details", `${own}/more`],
    ["/account/security", "Security", `${own}/more`],
  ];

  const hit = details.find(([prefix]) => clean.startsWith(prefix));

  return {
    title: hit ? hit[1] : "EasyBuy4Me",
    root: false,
    home: false,
    fallback: hit ? hit[2] : "/group-leader/dashboard",
  };
}