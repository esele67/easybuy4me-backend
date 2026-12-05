const variants = {
  default: "bg-stone-100 text-stone-700 ring-stone-200",
  primary: "bg-primary-light text-primary ring-primary/15",
  success: "bg-green-50 text-green-700 ring-green-600/20",
  warning: "bg-amber-50 text-amber-700 ring-amber-600/20",
  danger: "bg-red-50 text-red-700 ring-red-600/20",
  info: "bg-blue-50 text-blue-700 ring-blue-600/20",
};

const sizes = {
  sm: "px-2 py-0.5 text-[11px]",
  md: "px-2.5 py-1 text-xs",
};

const Badge = ({
  children,
  variant = "default",
  size = "md",
  className = "",
}) => (
  <span
    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold ring-1 ring-inset ${
      variants[variant] || variants.default
    } ${sizes[size] || sizes.md} ${className}`}
  >
    <span className="h-1.5 w-1.5 rounded-full bg-current" />
    {children}
  </span>
);

export default Badge;