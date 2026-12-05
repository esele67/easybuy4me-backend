const Textarea = ({
  label,
  name,
  value,
  onChange,
  placeholder,
  error,
  hint,
  required = false,
  disabled = false,
  rows = 4,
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

    <textarea
      id={name}
      name={name}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      required={required}
      disabled={disabled}
      rows={rows}
      aria-invalid={Boolean(error)}
      className={`w-full resize-y rounded-xl border bg-white px-3.5 py-3 text-base outline-none transition placeholder:text-stone-400 focus:ring-4 focus:ring-primary/10 disabled:cursor-not-allowed disabled:bg-stone-100 sm:text-sm ${
        error ? "border-red-500" : "border-border focus:border-primary"
      } ${className}`}
      {...props}
    />

    {error && <p className="text-xs text-red-600">{error}</p>}
    {!error && hint && <p className="text-xs text-text-muted">{hint}</p>}
  </div>
);

export default Textarea;