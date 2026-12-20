import { Check } from "lucide-react";

export default function StepTracker({
  steps,
  current,
  label,
  labelFor = (step) => step,
}) {
  return (
    <ol className="flex" aria-label={label}>
      {steps.map((step, index) => {
        const reached = index <= current;

        return (
          <li key={step} className="relative flex-1 text-center">
            {index > 0 && (
              <span
                className={`absolute right-1/2 top-3 h-0.5 w-full ${
                  reached ? "bg-primary-dark" : "bg-line"
                }`}
              />
            )}
            <span
              className={`relative mx-auto flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                reached
                  ? "border-primary-dark bg-primary-dark text-white"
                  : "border-line bg-white"
              }`}
            >
              {reached && <Check size={13} strokeWidth={3} />}
            </span>
            <span
              className={`mt-1.5 block text-[10px] font-semibold capitalize sm:text-xs ${
                reached ? "text-primary-dark" : "text-text-muted"
              }`}
            >
              {labelFor(step)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}