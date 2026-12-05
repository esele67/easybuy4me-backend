const sizes = {
  sm: "h-8",
  md: "h-10",
  lg: "h-16",
};

const Logo = ({
  size = "md",
  showName = false,
  inverted = false,
  tile = false,
  className = "",
  imageClassName = "",
}) => {
  const image = (
    <img
      src="/logo.png"
      alt={showName ? "" : "EasyBuy4Me"}
      className={`${sizes[size] || sizes.md} w-auto max-w-full object-contain ${imageClassName}`}
    />
  );

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      {tile ? (
        <span className="flex shrink-0 rounded-xl bg-white p-1.5 shadow-sm">
          {image}
        </span>
      ) : (
        image
      )}

      {showName && (
        <span
          className={`text-lg font-extrabold tracking-tight ${
            inverted ? "text-white" : "text-primary"
          }`}
        >
          EasyBuy4Me
        </span>
      )}
    </div>
  );
};

export default Logo;