// hooks/useTheme.js  (replaces the earlier version)
// The member app is DARK by default. Only a member who switches to light mode
// in Profile has "light" saved.
import { useCallback, useEffect, useState } from "react";

const KEY = "easybuy4me_theme";
const EVENT = "easybuy4me-theme";

export const readTheme = () => {
  try {
    return localStorage.getItem(KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
};

export const applyTheme = (theme) => {
  const root = document.documentElement;
  if (theme === "dark") root.setAttribute("data-theme", "dark");
  else root.removeAttribute("data-theme");
};

export const clearTheme = () =>
  document.documentElement.removeAttribute("data-theme");

// Used by the switch in Profile.
export default function useTheme() {
  const [theme, setTheme] = useState(readTheme);

  useEffect(() => {
    const sync = () => setTheme(readTheme());
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);

  const setDark = useCallback((on) => {
    const next = on ? "dark" : "light";

    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* storage unavailable: the choice lasts until the page is closed */
    }

    applyTheme(next);
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return { theme, isDark: theme === "dark", setDark };
}