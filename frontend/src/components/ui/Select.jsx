import { ChevronDown } from "lucide-react";

const Select = ({
  label,
  name,
  value,
  onChange,
  options = [],
  placeholder = "Select an option",
  error,
  hint,
  required = false,
  disabled = false,
  className = "",
  ...props
}) => (
  <div className="w-full space-y-1.5">
    {label && (
      <label htmlFor={name} className="block text-sm font-semibold">
        {label}
        {required && <span className="ml-1 text-red-600">*</span>}
      </label>
    )}

    <div className="relative">
      <select
        id={name}
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        className={`min-h-11 w-full appearance-none rounded-xl border bg-white py-2.5 pl-3.5 pr-10 text-base outline-none transition focus:ring-4 focus:ring-primary/10 disabled:cursor-not-allowed disabled:bg-stone-100 sm:text-sm ${
          error ? "border-red-500" : "border-border focus:border-primary"
        } ${className}`}
        {...props}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
      </select>

      <ChevronDown
        size={17}
        className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-text-muted"
      />
    </div>

    {error && <p className="text-xs text-red-600">{error}</p>}
    {!error && hint && <p className="text-xs text-text-muted">{hint}</p>}
  </div>
);

export default Select;