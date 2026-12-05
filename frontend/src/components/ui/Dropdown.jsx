import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { MoreVertical } from "lucide-react";

const Dropdown = ({ trigger, items = [], align = "right" }) => {
  const [position, setPosition] = useState(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const isOpen = Boolean(position);

  const toggle = (event) => {
    event.stopPropagation();
    if (isOpen) return setPosition(null);

    const rect = buttonRef.current.getBoundingClientRect();
    const openUp = window.innerHeight - rect.bottom < items.length * 44 + 24;

    setPosition({
      ...(openUp
        ? { bottom: window.innerHeight - rect.top + 6 }
        : { top: rect.bottom + 6 }),
      ...(align === "left"
        ? { left: rect.left }
        : { right: document.documentElement.clientWidth - rect.right }),
    });
  };

  useEffect(() => {
    if (!isOpen) return;

    const close = () => setPosition(null);
    const handleOutside = (e) => {
      if (
        !buttonRef.current?.contains(e.target) &&
        !menuRef.current?.contains(e.target)
      ) {
        close();
      }
    };
    const handleKey = (e) => e.key === "Escape" && close();

    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleKey);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);

    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [isOpen]);

  return (
    <div className="inline-block">
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={trigger ? undefined : "Open actions"}
        className="flex min-h-10 min-w-10 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-stone-100 group-hover/row:text-white group-hover/row:hover:bg-white/20"
      >
        {trigger || <MoreVertical size={19} />}
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={position}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-[60] min-w-48 animate-fade-up rounded-xl border border-border bg-white p-1.5 text-text shadow-xl"
          >
            {items.map((item, index) => (
              <button
                key={item.label || index}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setPosition(null);
                  item.onClick?.();
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  item.danger
                    ? "text-red-600 hover:bg-red-50"
                    : "hover:bg-background"
                }`}
              >
                {item.icon && <span>{item.icon}</span>}
                {item.label}
              </button>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
};

export default Dropdown;