import { Link } from "react-router-dom";
import PageHeader from "./PageHeader";
import { StatCardSkeleton } from "../ui/Skeleton";

function StatCard({ label, value, description, icon: Icon, path }) {
  const Wrapper = path ? Link : "div";

  return (
    <Wrapper
      {...(path ? { to: path } : {})}
      className="group relative block min-h-40 min-w-0 animate-fade-up overflow-hidden rounded-2xl border border-primary-dark/15 bg-cream p-5 no-underline shadow-md transition duration-200 hover:-translate-y-0.5 hover:border-primary-dark hover:bg-primary-dark hover:shadow-lg hover:shadow-primary-dark/25 sm:p-6"
    >
      {Icon && (
        <>
          <Icon
            size={96}
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-5 -right-2 text-primary opacity-[0.07] transition duration-200 group-hover:text-white group-hover:opacity-10"
          />
          <span className="absolute right-5 top-5 flex h-12 w-12 items-center justify-center rounded-xl bg-primary-dark text-white shadow-sm transition-colors duration-200 group-hover:bg-white group-hover:text-primary-dark">
            <Icon size={25} />
          </span>
        </>
      )}

      <p className="relative min-h-10 pr-14 text-sm font-bold text-text transition-colors duration-200 group-hover:text-white sm:text-base">
        {label}
      </p>
      <p className="relative mt-1 break-words text-4xl font-extrabold text-text transition-colors duration-200 group-hover:text-white">
        {value}
      </p>
      {description && (
        <p className="relative mt-2 text-sm text-text-muted transition-colors duration-200 group-hover:text-white/75">
          {description}
        </p>
      )}
    </Wrapper>
  );
}

export default function DashboardOverview({
  title,
  description,
  stats = [],
  loading = false,
}) {
  return (
    <div>
      <PageHeader title={title} description={description} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:gap-5">
        {loading
          ? Array.from({ length: 4 }, (_, i) => <StatCardSkeleton key={i} />)
          : stats.map((stat) => <StatCard key={stat.label} {...stat} />)}
      </div>
    </div>
  );
}