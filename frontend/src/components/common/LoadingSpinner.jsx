const sizes = {
  sm: "h-5 w-5 border-2",
  md: "h-8 w-8 border-[3px]",
  lg: "h-12 w-12 border-4",
};

const LoadingSpinner = ({
  size = "md",
  text = "Loading...",
  fullScreen = false,
}) => (
  <div
    role="status"
    className={`flex flex-col items-center justify-center gap-4 ${
      fullScreen ? "min-h-dvh bg-background" : "py-10"
    }`}
  >
    {fullScreen && (
      <img src="/logo.png" alt="EasyBuy4Me" className="h-16 w-auto animate-pulse" />
    )}

    <div
      className={`animate-spin rounded-full border-primary-light border-t-primary ${
        sizes[size] || sizes.md
      }`}
    />

    {text && <p className="text-sm text-text-muted">{text}</p>}
  </div>
);

export default LoadingSpinner;