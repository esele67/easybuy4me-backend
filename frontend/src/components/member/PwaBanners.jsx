import { CheckCircle2, Download, RefreshCw, Share, WifiOff } from "lucide-react";

import { usePwa } from "../../context/PwaContext";
import { Card } from "./ui";
import { primaryButtonClass } from "./controls";

// Thin strip under the app bar: offline, update available, or back online.
export function ConnectionBanner() {
  const { online, reconnected, updateReady, applyUpdate } = usePwa();

  if (!online) {
    return (
      <div
        role="status"
        className="flex items-center justify-center gap-2 bg-amber-100 px-4 py-2 text-center text-xs font-bold text-amber-900"
      >
        <WifiOff size={14} className="shrink-0" />
        You're offline. Payments and updates need an internet connection.
      </div>
    );
  }

  if (updateReady) {
    return (
      <div
        role="status"
        className="flex items-center justify-center gap-3 bg-primary-dark px-4 py-2 text-xs font-bold text-white"
      >
        <span>A new version of EasyBuy4Me is ready.</span>
        <button
          type="button"
          onClick={applyUpdate}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-primary-dark"
        >
          <RefreshCw size={13} />
          Update
        </button>
      </div>
    );
  }

  if (reconnected) {
    return (
      <div
        role="status"
        className="flex items-center justify-center gap-2 bg-green-100 px-4 py-2 text-center text-xs font-bold text-green-800"
      >
        <CheckCircle2 size={14} className="shrink-0" />
        Back online
      </div>
    );
  }

  return null;
}

// Shown on the Me screen until the app is installed.
export function InstallCard() {
  const { canInstall, isIos, install } = usePwa();

  if (canInstall) {
    return (
      <Card className="mt-6 flex items-center gap-4 p-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-dark text-white">
          <Download size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-extrabold text-text">Install EasyBuy4Me</p>
          <p className="text-xs text-text-muted">
            Open it from your home screen, like any other app.
          </p>
        </div>
        <button
          type="button"
          onClick={install}
          className={`${primaryButtonClass} !h-11 !px-5`}
        >
          Install
        </button>
      </Card>
    );
  }

  if (isIos) {
    return (
      <Card className="mt-6 flex items-start gap-4 p-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-dark text-white">
          <Share size={21} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-extrabold text-text">Add to Home Screen</p>
          <p className="mt-0.5 text-xs leading-5 text-text-muted">
            In Safari, tap the Share button, then choose "Add to Home Screen"
            to install EasyBuy4Me.
          </p>
        </div>
      </Card>
    );
  }

  return null;
}