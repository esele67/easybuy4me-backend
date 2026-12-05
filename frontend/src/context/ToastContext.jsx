import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

const ToastContext = createContext(null);

const DURATION = 4000;

const styles = {
  success: {
    title: "Success",
    icon: CheckCircle2,
    chip: "bg-green-100 text-green-700",
    bar: "bg-green-500",
  },
  error: {
    title: "Something went wrong",
    icon: AlertCircle,
    chip: "bg-primary-dark text-white",
    bar: "bg-primary-dark",
  },
  info: {
    title: "Notice",
    icon: Info,
    chip: "bg-blush text-primary-dark",
    bar: "bg-primary",
  },
};

function ToastItem({ toast, onClose }) {
  const [running, setRunning] = useState(false);
  const current = styles[toast.type] || styles.info;
  const Icon = current.icon;

  useEffect(() => {
    const timer = setTimeout(() => onClose(toast.id), DURATION);
    const frame = requestAnimationFrame(() => setRunning(true));

    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [toast.id, onClose]);

  return (
    <div
      role={toast.type === "error" ? "alert" : "status"}
      className="relative animate-fade-up overflow-hidden rounded-2xl border border-line bg-cream shadow-xl"
    >
      <div className="flex items-start gap-3 p-4">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${current.chip}`}
        >
          <Icon size={21} />
        </span>

        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-sm font-extrabold text-text">{current.title}</p>
          <p className="mt-0.5 break-words text-sm leading-5 text-text-muted">
            {toast.message}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onClose(toast.id)}
          aria-label="Close notification"
          className="shrink-0 rounded-lg p-1.5 text-text-muted transition hover:bg-blush hover:text-primary"
        >
          <X size={17} />
        </button>
      </div>

      {/* Countdown bar */}
      <div className="h-1 w-full bg-line/60">
        <div
          className={`h-full ${current.bar}`}
          style={{
            width: running ? "0%" : "100%",
            transition: `width ${DURATION}ms linear`,
          }}
        />
      </div>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = "success") => {
    const id = `${Date.now()}-${Math.random()}`;

    setToasts((current) => [...current, { id, message, type }]);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}

      <div className="pointer-events-none fixed right-4 top-4 z-[100] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-3 sm:right-6 sm:top-6">
        {toasts.map((toast) => (
          <div key={toast.id} className="pointer-events-auto">
            <ToastItem toast={toast} onClose={removeToast} />
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);

  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }

  return context;
}