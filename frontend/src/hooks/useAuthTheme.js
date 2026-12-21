// hooks/useAuthTheme.js
// The sign-in pages are shared by every role, and the app can't know who is
// signing in until after they sign in. So the theme follows the screen:
//   - desktop (1024px and wider, Tailwind's lg) -> light pages
//   - phones and tablets                        -> dark pages
// It reacts live when the window is resized or the device is rotated.
import { useLayoutEffect } from "react";
import { applyTheme, clearTheme, readTheme } from "./useTheme";

const ROLE_KEY = "easybuy4me_last_role";
const LIGHT_ROLES = ["admin", "administrator", "super_admin"];
const DESKTOP_QUERY = "(min-width: 1024px)";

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

// Role-based choice from before. The sign-in pages no longer use it, but it
// is kept exported in case another file still imports it.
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
    const query = window.matchMedia(DESKTOP_QUERY);
    const sync = () => applyTheme(query.matches ? "light" : "dark");

    sync();

    if (query.addEventListener) {
      query.addEventListener("change", sync);
    } else {
      query.addListener(sync); // older Safari
    }

    return () => {
      if (query.removeEventListener) {
        query.removeEventListener("change", sync);
      } else {
        query.removeListener(sync);
      }
      clearTheme();
    };
  }, []);
}