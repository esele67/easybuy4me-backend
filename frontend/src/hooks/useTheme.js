// hooks/useTheme.js  (replaces your current version)
// The member app is LIGHT by default. Only a member who switches on dark mode
// in Profile has "dark" saved on their device.
import { useCallback, useEffect, useState } from "react";

const KEY = "easybuy4me_theme";
const EVENT = "easybuy4me-theme";

export const readTheme = () => {
  try {
    return localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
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