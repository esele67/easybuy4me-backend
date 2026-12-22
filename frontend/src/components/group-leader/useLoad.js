import { useCallback, useEffect, useState } from "react";

// Loads once per key; reload() refreshes without clearing what is on screen.
export default function useLoad(loader, key = "") {
  const [state, setState] = useState({ data: null, error: "", loading: true });

  const reload = useCallback(async () => {
    try {
      const response = await loader();
      setState({ data: response.data, error: "", loading: false });
    } catch (error) {
      setState((previous) => ({
        data: previous.data,
        error: error.response?.data?.message || "Unable to load. Check your connection and try again.",
        loading: false,
      }));
    }
    // The key says when the loader changes; loaders are written inline.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { ...state, reload };
}
