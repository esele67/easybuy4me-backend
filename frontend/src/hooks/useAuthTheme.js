// hooks/useAuthTheme.js  (NEW FILE)
// The sign-in pages are shared by every role and the app can't know who is
// signing in until after they sign in. So it remembers the role that last
// signed in on this device:
//   - admin / administrator / super_admin  -> light pages
//   - everyone else (members, group leaders, first-time visitors) -> dark
//     pages, unless they chose light mode in Profile.
import { useLayoutEffect } from "react";
import { applyTheme, clearTheme, readTheme } from "./useTheme";

const ROLE_KEY = "easybuy4me_last_role";
const LIGHT_ROLES = ["admin", "administrator", "super_admin"];

const normalize = (role) =>
  String(role || "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

// Call right after a successful sign-in.
export const rememberRole = (user) => {
  const role = normalize(user?.role);
  if (!role) return;

  try {
    localStorage.setItem(ROLE_KEY, role);
  } catch {
    /* ignore */
  }
};

export const authThemeFor = () => {
  let role = "";

  try {
    role = localStorage.getItem(ROLE_KEY) || "";
  } catch {
    /* ignore */
  }

  return LIGHT_ROLES.includes(role) ? "light" : readTheme();
};

// Used once, inside AuthLayout.
export default function useAuthTheme() {
  useLayoutEffect(() => {
    applyTheme(authThemeFor());
    return clearTheme;
  }, []);
}