// components/member/AppearanceCard.jsx  (replaces your current version)
import { Moon } from "lucide-react";

import useTheme from "../../hooks/useTheme";
import { Card, IconTile } from "./ui";

export default function AppearanceCard() {
  const { isDark, setDark } = useTheme();

  return (
    <section>
      <h2 className="mb-2 px-1 text-xs font-extrabold uppercase tracking-wider text-text-muted">
        Appearance
      </h2>
      <Card className="flex items-center gap-3 p-4">
        <IconTile icon={Moon} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold text-text">Dark mode</p>
          <p className="text-[13px] text-text-muted">
            {isDark ? "On" : "Off"} · easier on the eyes at night
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isDark}
          aria-label="Dark mode"
          onClick={() => setDark(!isDark)}
          className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${
            isDark ? "bg-primary-dark" : "bg-[#d4cecb]"
          }`}
        >
          <span
            className={`absolute left-1 top-1 h-6 w-6 rounded-full bg-[#fff] shadow transition-transform ${
              isDark ? "translate-x-6" : "translate-x-0"
            }`}
          />
        </button>
      </Card>
    </section>
  );
}