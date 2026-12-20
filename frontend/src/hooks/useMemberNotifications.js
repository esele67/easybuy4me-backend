import { useCallback, useEffect, useRef, useState } from "react";
import reviewService from "../services/reviewService";

const CHANGED_EVENT = "eb4m:notifications-changed";
const POLL_MS = 2 * 60 * 1000;

// One source of truth for the notification list and unread count. The layout
// polls (so the badge stays fresh); the Notifications page just loads. When
// notifications are marked read, every instance refreshes via a window event.
export default function useMemberNotifications({ poll = false } = {}) {
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError("");
    }

    try {
      const response = await reviewService.getNotifications();
      if (!mounted.current) return;

      setItems(response?.data?.notifications || []);
      setUnread(Number(response?.data?.unread) || 0);
    } catch (err) {
      if (mounted.current && !silent) {
        setError(
          err?.response?.data?.message || "Unable to load your notifications."
        );
      }
    } finally {
      if (mounted.current && !silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const refresh = () => load({ silent: true });
    window.addEventListener(CHANGED_EVENT, refresh);

    let timer;
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };

    if (poll) {
      timer = setInterval(refresh, POLL_MS);
      document.addEventListener("visibilitychange", onVisible);
    }

    return () => {
      window.removeEventListener(CHANGED_EVENT, refresh);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [load, poll]);

  const markAllRead = useCallback(async () => {
    setUnread(0);

    try {
      await reviewService.markNotificationsRead();
      window.dispatchEvent(new Event(CHANGED_EVENT));
    } catch {
      // The next refresh restores the real count if this failed.
    }
  }, []);

  return { items, unread, loading, error, reload: load, markAllRead };
}