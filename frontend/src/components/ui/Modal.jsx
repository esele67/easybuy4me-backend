// components/ui/Modal.jsx
// Phones: a bottom sheet (slides up, grab handle, drag down to close).
// Desktop: a centred dialog. Same props as before, so nothing else changes.
import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";

const sizes = {
  sm: "sm:max-w-sm",
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-4xl",
};

const CLOSE_DISTANCE = 110;

const Modal = ({
  isOpen,
  onClose,
  title,
  description,
  children,
  size = "md",
  showCloseButton = true,
}) => {
  const titleId = useId();
  const startY = useRef(null);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    const handleKey = (e) => e.key === "Escape" && onClose?.();

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKey);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Dragging the handle or the title area pulls the sheet down.
  const onTouchStart = (event) => {
    startY.current = event.touches[0].clientY;
    setDragging(true);
  };

  const onTouchMove = (event) => {
    if (startY.current == null) return;
    setDragY(Math.max(0, event.touches[0].clientY - startY.current));
  };

  const onTouchEnd = () => {
    const shouldClose = dragY > CLOSE_DISTANCE;

    startY.current = null;
    setDragging(false);
    setDragY(0);

    if (shouldClose) onClose?.();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-black/45 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        style={dragY > 0 ? { transform: `translateY(${dragY}px)` } : undefined}
        className={`flex max-h-[92dvh] w-full animate-sheet-up flex-col overflow-hidden rounded-t-[28px] bg-white shadow-xl sm:animate-fade-up sm:rounded-3xl ${
          dragging ? "" : "transition-transform duration-200"
        } ${sizes[size] || sizes.md}`}
      >
        <div
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          className="shrink-0 touch-none sm:touch-auto"
        >
          <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-gray-300 sm:hidden" />

          {(title || showCloseButton) && (
            <div className="flex items-start justify-between gap-4 px-5 pb-3 pt-3 sm:pt-5">
              <div className="min-w-0">
                {title && (
                  <h2
                    id={titleId}
                    className="text-xl font-extrabold tracking-tight text-text"
                  >
                    {title}
                  </h2>
                )}
                {description && (
                  <p className="mt-1 text-sm text-text-muted">{description}</p>
                )}
              </div>

              {showCloseButton && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="ml-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-text-muted transition active:bg-black/10"
                >
                  <X size={18} />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="overflow-y-auto px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2">
          {children}
        </div>
      </div>
    </div>
  );
};

export default Modal;