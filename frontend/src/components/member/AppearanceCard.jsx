// components/member/AppearanceCard.jsx  (replaces the earlier version)
import { Sun } from "lucide-react";

import useTheme from "../../hooks/useTheme";
import { Card, IconTile } from "./ui";

export default function AppearanceCard() {
  const { isDark, setDark } = useTheme();
  const lightOn = !isDark;

  return (
    <section>
      <h2 className="mb-2 px-1 text-xs font-extrabold uppercase tracking-wider text-text-muted">
        Appearance
      </h2>
      <Card className="flex items-center gap-3 p-4">
        <IconTile icon={Sun} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold text-text">Light mode</p>
          <p className="text-[13px] text-text-muted">
            {lightOn ? "On · white background" : "Off · dark background"}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={lightOn}
          aria-label="Light mode"
          onClick={() => setDark(lightOn)}
          className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${
            lightOn ? "bg-primary-dark" : "bg-[#5b5253]"
          }`}
        >
          <span
            className={`absolute left-1 top-1 h-6 w-6 rounded-full bg-[#fff] shadow transition-transform ${
              lightOn ? "translate-x-6" : "translate-x-0"
            }`}
          />
        </button>
      </Card>
    </section>
  );
}