// components/auth/SocialButtons.jsx
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FcGoogle } from "react-icons/fc";
import { useAuth } from "../../context/AuthContext";
import { rememberRole } from "../../hooks/useAuthTheme";
import {
  clearNewSignup,
  markNewSignup,
  getLandingPath,
} from "../../utils/onboarding";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const GIS_SRC = "https://accounts.google.com/gsi/client";

let gisPromise = null;

function loadGoogleScript() {
  if (window.google?.accounts?.id) return Promise.resolve();

  if (!gisPromise) {
    gisPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = GIS_SRC;
      script.async = true;
      script.defer = true;
      script.onload = resolve;
      script.onerror = () => {
        gisPromise = null;
        script.remove();
        reject(new Error("Failed to load Google script"));
      };
      document.head.appendChild(script);
    });
  }

  return gisPromise;
}

const readDark = () => document.documentElement.dataset.theme === "dark";

// True while the page is in dark mode, and follows it when it changes
// (for example when the window is resized past the desktop breakpoint).
function usePageIsDark() {
  const [dark, setDark] = useState(readDark);

  useEffect(() => {
    setDark(readDark());

    const observer = new MutationObserver(() => setDark(readDark()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    return () => observer.disconnect();
  }, []);

  return dark;
}

export default function SocialButtons({ onError, remember = true }) {
  const { loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const buttonRef = useRef(null);
  const busyRef = useRef(false);
  const handlerRef = useRef(null);
  const initializedRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(!GOOGLE_CLIENT_ID);
  const dark = usePageIsDark();

  handlerRef.current = async (response) => {
    if (busyRef.current || !response?.credential) return;

    busyRef.current = true;
    setBusy(true);
    onError?.("");

    try {
      const data = await loginWithGoogle(response.credential, {
        remember,
        beforeSession: (d) => {
          if (d.is_new_user) markNewSignup(d.user);
          else clearNewSignup();
        },
      });

      const authenticatedUser = data.user;
      rememberRole(authenticatedUser);

      const hasPhone = Boolean(
        String(authenticatedUser?.phone || "").trim()
      );

      if (data.is_new_user || !hasPhone) {
        navigate("/onboarding", { replace: true });
      } else {
        navigate(
          location.state?.from || getLandingPath(authenticatedUser),
          { replace: true }
        );
      }
    } catch (err) {
      clearNewSignup();
      onError?.(
        err.response?.data?.message ||
          "Google sign-in failed. Please try again."
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  // Draws the Google button. Runs again when the page switches between
  // light and dark, so the button always matches the page.
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return undefined;

    let cancelled = false;

    loadGoogleScript()
      .then(() => {
        if (cancelled || !buttonRef.current) return;

        if (!initializedRef.current) {
          window.google.accounts.id.initialize({
            client_id: GOOGLE_CLIENT_ID,
            callback: (response) => handlerRef.current?.(response),
          });
          initializedRef.current = true;
        }

        const width = Math.min(
          400,
          Math.max(200, Math.floor(buttonRef.current.offsetWidth || 320))
        );

        buttonRef.current.innerHTML = "";
        window.google.accounts.id.renderButton(buttonRef.current, {
          type: "standard",
          theme: dark ? "filled_black" : "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          logo_alignment: "left",
          width,
        });
      })
      .catch(() => {
        if (!cancelled) setUnavailable(true);
      });

    return () => {
      cancelled = true;
    };
  }, [dark]);

  return (
    <div className="mt-4 lg:[@media(max-height:760px)]:mt-3">
      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-[#e8dcd3] dark:bg-line" />
        <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">
          Or continue with
        </span>
        <span className="h-px flex-1 bg-[#e8dcd3] dark:bg-line" />
      </div>

      {unavailable ? (
        <button
          type="button"
          onClick={() =>
            onError?.(
              "Google sign-in is not available right now. Please use email and password."
            )
          }
          className="mt-3 flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-[#e8dcd3] bg-white text-sm font-bold text-primary-dark transition hover:bg-[#f3e8e1] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-dark/40 dark:border-line dark:text-text dark:hover:bg-white/10"
        >
          <FcGoogle className="h-5 w-5" aria-hidden="true" />
          Continue with Google
        </button>
      ) : (
        <div className="relative mt-3">
          <div
            ref={buttonRef}
            className={`flex min-h-[44px] w-full justify-center ${
              busy ? "pointer-events-none opacity-50" : ""
            }`}
          />
          {busy && (
            <p className="mt-2 text-center text-xs font-semibold text-text-muted">
              Signing you in with Google...
            </p>
          )}
        </div>
      )}
    </div>
  );
}