// components/member/controls.jsx
import { Minus, Plus } from "lucide-react";

// Filled inputs (grey field, brand outline when focused), 16px text so
// iPhones do not zoom in, 48px tall for easy tapping.
export const inputClass =
  "h-12 w-full rounded-xl border border-transparent bg-black/[0.05] px-4 text-base text-text outline-none transition placeholder:text-stone-400 focus:border-primary-dark focus:bg-white focus:ring-4 focus:ring-primary/10 disabled:cursor-not-allowed disabled:opacity-60";

export const textareaClass =
  "w-full resize-none rounded-xl border border-transparent bg-black/[0.05] px-4 py-3 text-base text-text outline-none transition placeholder:text-stone-400 focus:border-primary-dark focus:bg-white focus:ring-4 focus:ring-primary/10 disabled:cursor-not-allowed disabled:opacity-60";

// Main action: solid brand colour. Other action: soft tinted button.
export const primaryButtonClass =
  "inline-flex h-[52px] items-center justify-center gap-2 rounded-2xl bg-primary-dark px-6 text-[15px] font-bold text-white transition active:scale-[0.98] active:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";

export const secondaryButtonClass =
  "inline-flex h-[52px] items-center justify-center gap-2 rounded-2xl bg-blush px-6 text-[15px] font-bold text-primary-dark transition active:scale-[0.98] active:opacity-80 disabled:cursor-not-allowed disabled:opacity-50";

export function Chip({ active, onClick, children, count }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[13px] font-semibold transition active:scale-95 ${
        active
          ? "bg-primary-dark text-white"
          : "bg-white text-text shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
      }`}
    >
      {children}
      {count !== undefined && (
        <span
          className={`text-xs ${active ? "text-white/75" : "text-text-muted"}`}
        >
          {count}
        </span>
      )}
    </button>
  );
}

// Swipeable row of chips that bleeds to the screen edge on phones.
export function ChipRow({ children, label, className = "" }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden ${className}`}
    >
      {children}
    </div>
  );
}

export function Field({ label, htmlFor, hint, error, children }) {
  return (
    <div>
      <label
        htmlFor={htmlFor}
        className="mb-1.5 block text-sm font-semibold text-text"
      >
        {label}
        {hint && (
          <span className="ml-1 font-normal text-text-muted">({hint})</span>
        )}
      </label>
      {children}
      {error && (
        <p className="mt-1.5 text-xs font-semibold text-red-600">{error}</p>
      )}
    </div>
  );
}

// iOS-style segmented control: a grey track with a white "thumb" on the
// chosen option.
export function Segmented({ options, value, onChange, label }) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid grid-cols-2 gap-1 rounded-xl bg-black/[0.06] p-1 sm:grid-cols-4"
    >
      {options.map(([optionValue, optionLabel]) => (
        <button
          key={optionValue}
          type="button"
          role="radio"
          aria-checked={value === optionValue}
          onClick={() => onChange(optionValue)}
          className={`h-10 rounded-lg text-[13px] font-semibold transition active:scale-95 ${
            value === optionValue
              ? "bg-white text-primary-dark shadow-[0_1px_3px_rgba(0,0,0,0.12)]"
              : "text-text-muted"
          }`}
        >
          {optionLabel}
        </button>
      ))}
    </div>
  );
}

const stepperButton =
  "flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blush text-primary-dark transition active:scale-90 disabled:cursor-not-allowed disabled:opacity-40";

// value is a string so the field can be empty while typing.
export function Stepper({ id, value, onChange, max = Infinity, label = "units" }) {
  const units = Number(value);
  const valid = Number.isInteger(units) && units >= 1 && units <= max;

  const set = (next) =>
    onChange(String(Math.max(1, Math.min(max, Number(next) || 1))));

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        disabled={!valid || units <= 1}
        onClick={() => set(units - 1)}
        className={stepperButton}
      >
        <Minus size={20} />
      </button>

      <input
        id={id}
        type="number"
        inputMode="numeric"
        min="1"
        max={Number.isFinite(max) ? max : undefined}
        step="1"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => set(value)}
        className="h-12 min-w-0 flex-1 rounded-xl border border-transparent bg-black/[0.05] px-3 text-center text-xl font-extrabold text-text outline-none focus:border-primary-dark focus:bg-white focus:ring-4 focus:ring-primary/10"
      />

      <button
        type="button"
        aria-label={`Increase ${label}`}
        disabled={valid && units >= max}
        onClick={() => set((valid ? units : 0) + 1)}
        className={stepperButton}
      >
        <Plus size={20} />
      </button>
    </div>
  );
}