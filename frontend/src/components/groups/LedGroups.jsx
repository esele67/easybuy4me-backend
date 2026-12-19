import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ChevronRight } from "lucide-react";

import memberService from "../../services/memberService";
import ProductThumb from "../ui/ProductThumb";

const statusStyles = {
  open: "bg-green-100 text-green-700",
  ordered: "bg-blue-100 text-blue-700",
  completed: "bg-purple-100 text-purple-700",
  cancelled: "bg-red-100 text-red-700",
};

const titleCase = (value) =>
  String(value || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function LedGroups({ basePath, hideWhenEmpty = false }) {
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    memberService
      .getLedGroups()
      .then((response) => {
        if (active) setGroups(response?.data?.groups || []);
      })
      .catch((err) => {
        if (active) {
          setError(
            err?.response?.data?.message || "Unable to load the groups you lead."
          );
        }
      });

    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        <AlertCircle size={19} className="mt-0.5 shrink-0" />
        <p>{error}</p>
      </div>
    );
  }

  if (!groups || (hideWhenEmpty && groups.length === 0)) return null;

  return (
    <section className="space-y-5 rounded-2xl border border-white/50 bg-cream p-4 shadow-md sm:p-6">
      <div className="flex gap-4">
        <span className="w-1.5 shrink-0 rounded-full bg-primary" />
        <div>
          <h2 className="text-xl font-extrabold text-text">Groups you lead</h2>
          <p className="text-sm text-text-muted">
            {groups.length} {groups.length === 1 ? "group" : "groups"}
          </p>
        </div>
      </div>

      {groups.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line bg-white p-6 text-center text-sm text-text-muted">
          You are not leading any groups yet.
        </p>
      ) : (
        <div className="space-y-3">
          {groups.map((group) => (
            <Link
              key={group.id}
              to={`${basePath}/${group.id}`}
              className="group flex items-center gap-3 rounded-2xl border border-line bg-white p-3 transition duration-200 hover:border-primary-dark hover:bg-primary-dark hover:text-white hover:shadow-lg hover:shadow-primary-dark/25 sm:gap-4 sm:px-5"
            >
              <ProductThumb
                product={{
                  name: group.product?.name || group.name,
                  image: group.product?.image_url || "",
                }}
                size="h-12 w-12"
              />

              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{group.name}</p>
                <p className="truncate text-xs capitalize text-text-muted transition-colors duration-200 group-hover:text-white/75">
                  {group.product?.name || "Purchasing group"}
                  {group.review_status && ` · review ${group.review_status}`}
                </p>
              </div>

              <span
                className={`hidden shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold min-[420px]:inline-flex ${
                  statusStyles[group.status] || "bg-gray-100 text-gray-600"
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {titleCase(group.status)}
              </span>

              <ChevronRight
                size={20}
                className="shrink-0 transition group-hover:translate-x-1"
              />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}