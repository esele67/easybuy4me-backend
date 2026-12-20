// components/auth/AuthControls.jsx
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export function AuthField({ label, name, type = "text", icon: Icon, ...props }) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";

  return (
    <div className="relative min-w-0">
      <label htmlFor={name} className="sr-only">
        {label}
      </label>

      <Icon
        size={20}
        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-stone-500"
      />

      {/* h-12 = 48px touch target, text-base = 16px so iOS never zooms in */}
      <input
        id={name}
        name={name}
        type={isPassword && visible ? "text" : type}
        placeholder={label}
        className={`h-12 w-full rounded-xl border border-line bg-white/60 pl-12 text-base text-text outline-none transition placeholder:text-stone-400 focus:border-primary-dark focus:ring-4 focus:ring-primary/10 dark:border-transparent dark:bg-fill dark:focus:border-primary-dark lg:[@media(max-height:760px)]:h-11 ${
          isPassword ? "pr-12" : "pr-3"
        }`}
        {...props}
      />

      {isPassword && (
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-white/10"
        >
          {visible ? <Eye size={19} /> : <EyeOff size={19} />}
        </button>
      )}
    </div>
  );
}

export function SubmitButton({ loading, loadingText, children }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary-dark text-base font-bold text-white shadow-md transition hover:bg-sidebar active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 lg:[@media(max-height:760px)]:h-11"
    >
      {loading && (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
      )}
      {loading ? loadingText : children}
    </button>
  );
}

export function AuthError({ message }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-500/30"
    >
      {message}
    </div>
  );
}