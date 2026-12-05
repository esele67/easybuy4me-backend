import { PackageOpen } from "lucide-react";
import { Button } from "../ui";

const EmptyState = ({
  title = "Nothing here yet",
  description = "There is no data to display at the moment.",
  icon: Icon = PackageOpen,
  actionLabel,
  onAction,
}) => (
  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-white px-5 py-14 text-center">
    <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-light text-primary ring-8 ring-primary-light/40">
      <Icon size={28} />
    </div>

    <h3 className="text-lg font-bold">{title}</h3>
    <p className="mt-2 max-w-sm text-sm text-text-muted">{description}</p>

    {actionLabel && onAction && (
      <Button className="mt-6 w-full sm:w-auto" onClick={onAction}>
        {actionLabel}
      </Button>
    )}
  </div>
);

export default EmptyState;