import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const PwaContext = createContext(null);

const isStandalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia?.("(display-mode: standalone)").matches ||
    window.navigator.standalone === true);

const isIosDevice = () =>
  typeof navigator !== "undefined" &&
  /iphone|ipad|ipod/i.test(navigator.userAgent);

export function PwaProvider({ children }) {
  const [installEvent, setInstallEvent] = useState(null);
  const [installed, setInstalled] = useState(isStandalone);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [reconnected, setReconnected] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);

  const waitingWorker = useRef(null);
  const applying = useRef(false);

  // Install prompt (Android and desktop Chrome / Edge).
  useEffect(() => {
    const onPrompt = (event) => {
      event.preventDefault();
      setInstallEvent(event);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallEvent(null);
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  // Connection status.
  useEffect(() => {
    let timer;

    const goOnline = () => {
      setOnline(true);
      setReconnected(true);
      clearTimeout(timer);
      timer = setTimeout(() => setReconnected(false), 3500);
    };

    const goOffline = () => {
      clearTimeout(timer);
      setReconnected(false);
      setOnline(false);
    };

    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  // Service worker: production builds only, so development is never cached.
  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) {
      return undefined;
    }

    let cancelled = false;
    let removeVisibility = () => {};

    const onControllerChange = () => {
      if (applying.current) window.location.reload();
    };

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      onControllerChange
    );

    const flagUpdate = (worker) => {
      waitingWorker.current = worker;
      setUpdateReady(true);
    };

    navigator.serviceWorker
      .register("/sw.js")
      .then((registration) => {
        if (cancelled) return;

        if (registration.waiting && navigator.serviceWorker.controller) {
          flagUpdate(registration.waiting);
        }

        registration.addEventListener("updatefound", () => {
          const worker = registration.installing;
          if (!worker) return;

          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              flagUpdate(worker);
            }
          });
        });

        // Look for a new version whenever the app comes back to the screen.
        const check = () => {
          if (document.visibilityState === "visible") {
            registration.update().catch(() => {});
          }
        };

        document.addEventListener("visibilitychange", check);
        removeVisibility = () =>
          document.removeEventListener("visibilitychange", check);
      })
      .catch(() => {
        // The app works without it; there is simply no offline shell.
      });

    return () => {
      cancelled = true;
      removeVisibility();
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange
      );
    };
  }, []);

  const install = useCallback(async () => {
    if (!installEvent) return "unavailable";

    installEvent.prompt();
    const choice = await installEvent.userChoice;
    setInstallEvent(null);

    return choice.outcome;
  }, [installEvent]);

  const applyUpdate = useCallback(() => {
    applying.current = true;

    if (waitingWorker.current) {
      waitingWorker.current.postMessage({ type: "SKIP_WAITING" });
    } else {
      window.location.reload();
    }
  }, []);

  const value = useMemo(
    () => ({
      online,
      reconnected,
      updateReady,
      applyUpdate,
      installed,
      canInstall: Boolean(installEvent) && !installed,
      isIos: isIosDevice() && !installed,
      install,
    }),
    [
      online,
      reconnected,
      updateReady,
      applyUpdate,
      installed,
      installEvent,
      install,
    ]
  );

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}

export function usePwa() {
  const context = useContext(PwaContext);

  if (!context) {
    throw new Error("usePwa must be used within a PwaProvider");
  }

  return context;
}