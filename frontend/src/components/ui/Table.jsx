import { TableSkeleton } from "./Skeleton";

const Table = ({
  columns = [],
  data = [],
  loading = false,
  emptyMessage = "No records found.",
  rowKey = "id",
  onRowClick,
}) => {
  if (loading) return <TableSkeleton />;

  if (!data.length) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-white px-5 py-12 text-center text-sm text-text-muted">
        {emptyMessage}
      </div>
    );
  }

  const renderCell = (column, row, index) =>
    column.render ? column.render(row, index) : row[column.key] ?? "-";

  return (
    <>
      {/* Mobile cards */}
      <div className="space-y-3 md:hidden">
        {data.map((row, rowIndex) => (
          <div
            key={row[rowKey] ?? rowIndex}
            onClick={() => onRowClick?.(row)}
            className={`rounded-2xl border border-border bg-white p-4 shadow-sm transition-shadow ${
              onRowClick ? "cursor-pointer active:bg-background" : ""
            }`}
          >
            <dl className="space-y-3">
              {columns.map((column) =>
                column.key === "actions" ? (
                  <div
                    key={column.key}
                    className="flex justify-end border-t border-border pt-3"
                  >
                    {renderCell(column, row, rowIndex)}
                  </div>
                ) : (
                  <div
                    key={column.key}
                    className="flex items-start justify-between gap-4 text-sm"
                  >
                    <dt className="shrink-0 text-text-muted">{column.label}</dt>
                    <dd className="min-w-0 break-words text-right font-medium">
                      {renderCell(column, row, rowIndex)}
                    </dd>
                  </div>
                )
              )}
            </dl>
          </div>
        ))}
      </div>

      {/* Desktop: each row is a card that fills with the brand colour on hover */}
      <div className="hidden overflow-x-auto px-1 pb-2 md:block">
        <table className="w-full border-separate border-spacing-y-3 text-left text-sm">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-text-muted">
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={`whitespace-nowrap bg-background/70 px-5 py-3 font-semibold first:rounded-l-xl last:rounded-r-xl ${column.headerClassName || ""}`}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {data.map((row, rowIndex) => (
              <tr
                key={row[rowKey] ?? rowIndex}
                onClick={() => onRowClick?.(row)}
                className={`group/row transition-shadow duration-200 hover:shadow-lg hover:shadow-primary-dark/25 ${
                  onRowClick ? "cursor-pointer" : ""
                }`}
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={`border-y border-border bg-white px-5 py-4 transition-colors duration-200 first:rounded-l-xl first:border-l last:rounded-r-xl last:border-r group-hover/row:border-primary-dark group-hover/row:bg-primary-dark group-hover/row:text-white ${
                      column.cellClassName || ""
                    }`}
                  >
                    {renderCell(column, row, rowIndex)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
};

export default Table;