import { getPasswordErrors, isCommonPassword } from "../../utils/passwordPolicy";

const RULES = [
  ["At least 12 characters", (p) => p.length >= 12],
  ["Uppercase letter", (p) => /[A-Z]/.test(p)],
  ["Lowercase letter", (p) => /[a-z]/.test(p)],
  ["Number", (p) => /[0-9]/.test(p)],
  ["Special character", (p) => /[^A-Za-z0-9\s]/.test(p)],
  ["Not a common password", (p) => p.length > 0 && !isCommonPassword(p)],
];

export default function PasswordChecklist({ password, confirm }) {
  const valid = getPasswordErrors(password).length === 0;
  const [strength, width, color] = !valid
    ? ["Weak", "w-1/3", "bg-red-500"]
    : password.length < 16
      ? ["Medium", "w-2/3", "bg-amber-500"]
      : ["Strong", "w-full", "bg-green-500"];

  return (
    <div className="text-xs text-text-muted">
      {password && (
        <div className="mb-2" aria-live="polite">
          <div className="h-1.5 rounded-full bg-line">
            <div className={`h-full rounded-full ${width} ${color}`} />
          </div>
          <p className="mt-1 font-bold">Strength: {strength}</p>
        </div>
      )}
      <ul className="grid gap-x-3 gap-y-1 sm:grid-cols-2">
        {RULES.map(([label, test]) => {
          const met = test(password);
          return (
            <li key={label} className={met ? "text-green-700 dark:text-green-400" : ""}>
              <span aria-hidden="true">{met ? "✓" : "○"}</span> {label}
              <span className="sr-only">{met ? " (met)" : " (not met)"}</span>
            </li>
          );
        })}
      </ul>
      {confirm && (
        <p role="status" className={`mt-2 font-bold ${confirm === password ? "text-green-700 dark:text-green-400" : "text-red-600"}`}>
          {confirm === password ? "Passwords match" : "Passwords do not match"}
        </p>
      )}
    </div>
  );
}