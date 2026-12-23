
import UserAvatar from "./UserAvatar";

export default function PersonCell({
  person = {},
  subtitle = "",
  details = [],
}) {
  const name = person?.full_name || person?.name || "Unknown user";
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

  const visibleDetails = details.filter(
    ([, value]) =>
      value !== null && value !== undefined && value !== ""
  );

  return (
    <div className="flex min-w-0 items-start gap-3 text-left">
      <UserAvatar
        user={person}
        alt={name}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blush text-sm font-bold text-primary"
      >
        {initials || "?"}
      </UserAvatar>

      <div className="min-w-0">
        <p className="truncate text-sm font-bold text-text">
          {name}
        </p>

        {subtitle && (
          <p className="mt-0.5 truncate text-xs text-text-muted">
            {subtitle}
          </p>
        )}

        {visibleDetails.length > 0 && (
          <div className="mt-1 space-y-0.5">
            {visibleDetails.map(([label, value], index) => (
              <p
                key={`${label}-${index}`}
                className="text-xs text-text-muted"
              >
                {label && (
                  <span className="font-semibold">{label}: </span>
                )}
                {value}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
