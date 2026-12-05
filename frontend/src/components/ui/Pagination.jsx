import { ChevronLeft, ChevronRight } from "lucide-react";

const arrowClass =
  "flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-white hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-40";

const Pagination = ({ currentPage = 1, totalPages = 1, onPageChange }) => {
  if (totalPages <= 1) return null;

  const start = Math.max(1, currentPage - 2);
  const end = Math.min(totalPages, currentPage + 2);
  const pages = Array.from({ length: end - start + 1 }, (_, i) => start + i);

  return (
    <div className="flex items-center justify-between gap-3 py-4">
      <p className="text-sm text-text-muted">
        Page {currentPage} of {totalPages}
      </p>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage === 1}
          aria-label="Previous page"
          className={arrowClass}
        >
          <ChevronLeft size={18} />
        </button>

        {pages.map((page) => (
          <button
            key={page}
            type="button"
            onClick={() => onPageChange(page)}
            aria-current={currentPage === page ? "page" : undefined}
            className={`hidden h-10 min-w-10 rounded-xl px-3 text-sm font-semibold sm:block ${
              currentPage === page
                ? "bg-primary text-white"
                : "hover:bg-primary-light"
            }`}
          >
            {page}
          </button>
        ))}

        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage === totalPages}
          aria-label="Next page"
          className={arrowClass}
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
};

export default Pagination;