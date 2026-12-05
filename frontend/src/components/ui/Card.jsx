const paddingStyles = {
  none: "p-0",
  sm: "p-3 sm:p-4",
  md: "p-4 sm:p-5",
  lg: "p-5 sm:p-6",
};

const Card = ({
  children,
  title,
  description,
  actions,
  padding = "md",
  className = "",
  ...props
}) => (
  <div
    className={`min-w-0 rounded-2xl border border-border bg-white shadow-sm ${
      paddingStyles[padding] || paddingStyles.md
    } ${className}`}
    {...props}
  >
    {(title || description || actions) && (
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {title && <h3 className="text-base font-bold">{title}</h3>}
          {description && (
            <p className="mt-1 text-sm text-text-muted">{description}</p>
          )}
        </div>
        {actions && <div className="shrink-0">{actions}</div>}
      </div>
    )}
    {children}
  </div>
);

export default Card;