
import api from "./api";

// Extract the total number of records from common API response structures.
function getRecordCount(response, collectionKeys = []) {
  const payload = response?.data;

  if (Array.isArray(payload)) {
    return payload.length;
  }

  if (!payload || typeof payload !== "object") {
    return null;
  }

  const total =
    payload.meta?.total ??
    payload.pagination?.total ??
    payload.total ??
    payload.count;

  if (Number.isFinite(Number(total))) {
    return Number(total);
  }

  for (const key of collectionKeys) {
    if (Array.isArray(payload[key])) {
      return payload[key].length;
    }
  }

  if (Array.isArray(payload.items)) return payload.items.length;
  if (Array.isArray(payload.rows)) return payload.rows.length;
  if (Array.isArray(payload.results)) return payload.results.length;

  if (payload.data && payload.data !== payload) {
    return getRecordCount(
      { data: payload.data },
      collectionKeys
    );
  }

  return null;
}

const adminService = {
  getDashboardStats: async () => {
    const requests = await Promise.allSettled([
      api.get("/users"),
      api.get("/products"),
      api.get("/purchasing-groups"),
      api.get("/contributions/pending"),
    ]);

    const extract = (index, keys) => {
      const result = requests[index];

      if (result.status !== "fulfilled") {
        console.error("Dashboard request failed:", result.reason);
        return null;
      }

      return getRecordCount(result.value, keys);
    };

    return {
      users: extract(0, ["users"]),
      products: extract(1, ["products"]),
      groups: extract(2, ["groups", "purchasingGroups"]),
      pendingContributions: extract(3, ["contributions"]),
    };
  },
};

export default adminService;
