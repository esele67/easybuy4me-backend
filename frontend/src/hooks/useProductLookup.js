import { useCallback, useEffect, useState } from "react";
import purchasingGroupService from "../services/purchasingGroupService";

export default function useProductLookup() {
  const [groups, setGroups] = useState([]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const response = await purchasingGroupService.getGroups({
          page: 1,
          limit: 100,
        });
        const data = response?.data;
        const list = Array.isArray(data)
          ? data
          : data?.groups || data?.rows || data?.items || [];

        if (active) setGroups(list);
      } catch {
        // Pages still work; they show the placeholder image instead.
      }
    };

    load();

    return () => {
      active = false;
    };
  }, []);

  return useCallback(
    (group, groupId) => {
      const id = group?.id ?? group?.group_id ?? groupId;

      const match = groups.find((item) =>
        id
          ? String(item.id ?? item.group_id) === String(id)
          : group?.name && item.name === group.name
      );

      return {
        name:
          group?.product?.name ||
          group?.product?.title ||
          group?.product_name ||
          match?.product?.name ||
          match?.product?.title ||
          match?.product_name ||
          "Product unavailable",
        image:
          group?.product?.image_url ||
          group?.product_image_url ||
          match?.product?.image_url ||
          match?.product_image_url ||
          match?.image_url ||
          "",
      };
    },
    [groups]
  );
}