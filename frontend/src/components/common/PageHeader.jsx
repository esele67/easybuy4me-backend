const PageHeader = ({ title, description, action, breadcrumbs }) => (
  <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
    <div className="min-w-0">
      {breadcrumbs && (
        <p className="mb-2 text-xs font-semibold text-primary">{breadcrumbs}</p>
      )}
      <h1 className="break-words text-3xl font-extrabold tracking-tight text-text sm:text-4xl">
        {title}
      </h1>
      {description && (
        <p className="mt-2 text-sm text-text-muted sm:text-lg">{description}</p>
      )}
    </div>

    {action && <div className="shrink-0 *:w-full sm:*:w-auto">{action}</div>}
  </div>
);

export default PageHeader;