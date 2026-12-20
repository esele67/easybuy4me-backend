import { useEffect, useRef, useState } from "react";
import { ShoppingBag } from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import { hasBeenWelcomed, markWelcomed } from "../../utils/onboarding";

export const ILLUSTRATION_STYLES = `
  @keyframes wc-pulse {
    0%   { box-shadow: 0 0 0 0 rgb(107 15 18 / 0.35); }
    70%  { box-shadow: 0 0 0 14px rgb(107 15 18 / 0); }
    100% { box-shadow: 0 0 0 0 rgb(107 15 18 / 0); }
  }
  @keyframes wc-cart {
    0%, 100% { transform: translateY(0) rotate(0deg); }
    50% { transform: translateY(-3px) rotate(-1deg); }
  }
  @keyframes wc-drop {
    0%   { transform: translateY(-70px); opacity: 0; }
    12%  { opacity: 1; }
    28%  { transform: translateY(0); }
    34%  { transform: translateY(-5px); }
    40%  { transform: translateY(0); }
    85%  { transform: translateY(0); opacity: 1; }
    100% { transform: translateY(0); opacity: 0; }
  }
  @keyframes wc-swing {
    0%, 100% { transform: rotate(-9deg); }
    50% { transform: rotate(9deg); }
  }
  @keyframes wc-float {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-5px); }
  }
  @keyframes wc-twinkle {
    0%, 100% { opacity: 0.2; transform: scale(0.6); }
    50% { opacity: 1; transform: scale(1); }
  }
  @keyframes wc-ring {
    0%   { transform: scale(0.85); opacity: 0.6; }
    100% { transform: scale(1.5); opacity: 0; }
  }
  @keyframes wc-rise {
    from { opacity: 0; transform: translateY(10px); }
    to   { opacity: 1; transform: translateY(0); }
  }

  .wc-pulse { animation: wc-pulse 2.2s ease-out infinite; }
  .wc-rise { animation: wc-rise 0.5s ease-out both; animation-delay: var(--d, 0s); }

  .wc-art * { transform-box: fill-box; }
  .wc-cart { animation: wc-cart 2.6s ease-in-out infinite; transform-origin: 50% 100%; }
  .wc-item { animation: wc-drop 4.2s ease-in infinite; animation-delay: var(--d, 0s); }
  .wc-tag { animation: wc-swing 2.4s ease-in-out infinite; transform-origin: 50% 0%; }
  .wc-person { animation: wc-float 2.6s ease-in-out infinite; animation-delay: var(--d, 0s); }
  .wc-spark { animation: wc-twinkle 2.2s ease-in-out infinite; animation-delay: var(--d, 0s); transform-origin: 50% 50%; }
  .wc-ring { animation: wc-ring 2.4s ease-out infinite; animation-delay: var(--d, 0s); transform-origin: 50% 50%; }

  @media (prefers-reduced-motion: reduce) {
    .wc-pulse, .wc-rise, .wc-cart, .wc-tag, .wc-person, .wc-spark, .wc-ring { animation: none; }
    .wc-item { animation: none; opacity: 1; }
  }
`;

const MAROON = "var(--color-primary-dark, #6b0f12)";
const BLUSH = "var(--color-blush, #f6dcdc)";
const CREAM = "var(--color-cream, #fbf5ee)";

function Person({ x, y, delay }) {
  return (
    <g className="wc-person" style={{ "--d": delay }}>
      <circle cx={x} cy={y} r="14" fill={BLUSH} stroke={MAROON} strokeWidth="2" />
      <circle cx={x} cy={y - 3} r="4.5" fill={MAROON} />
      <path d={`M${x - 8} ${y + 10} q8 -9 16 0`} fill={MAROON} />
    </g>
  );
}

function Sparkle({ x, y, delay, size = 6 }) {
  return (
    <path
      className="wc-spark"
      style={{ "--d": delay }}
      d={`M${x} ${y - size} L${x + size * 0.3} ${y - size * 0.3} L${x + size} ${y} L${x + size * 0.3} ${y + size * 0.3} L${x} ${y + size} L${x - size * 0.3} ${y + size * 0.3} L${x - size} ${y} L${x - size * 0.3} ${y - size * 0.3} Z`}
      fill={MAROON}
    />
  );
}

// Animated "group buying" scene: products drop into a cart while a group
// of buyers looks on and a discount tag swings. The backdrop is a soft
// radial glow that fades into the page, so nothing frames the scene.
export function BuyingIllustration({ className = "w-full max-w-[11rem]" }) {
  return (
    <svg
      viewBox="0 0 240 190"
      role="img"
      aria-label="Shopping cart filling with products while a group of buyers saves together"
      className={`wc-art h-auto ${className}`}
    >
      <defs>
        <radialGradient id="wc-glow" cx="50%" cy="55%" r="55%">
          <stop offset="0%" stopColor={BLUSH} stopOpacity="0.9" />
          <stop offset="100%" stopColor={BLUSH} stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="120" cy="104" rx="118" ry="88" fill="url(#wc-glow)" />
      <ellipse cx="122" cy="170" rx="62" ry="6" fill={MAROON} opacity="0.12" />

      <g>
        <circle
          className="wc-ring"
          style={{ "--d": "0s" }}
          cx="120"
          cy="28"
          r="16"
          fill="none"
          stroke={MAROON}
          strokeWidth="1.5"
        />
        <Person x={84} y={34} delay="0.3s" />
        <Person x={120} y={26} delay="0s" />
        <Person x={156} y={34} delay="0.6s" />
      </g>

      <Sparkle x={34} y={64} delay="0s" size={7} />
      <Sparkle x={206} y={116} delay="0.7s" size={6} />
      <Sparkle x={48} y={138} delay="1.3s" size={5} />

      <g className="wc-cart">
        <g className="wc-item" style={{ "--d": "0s" }}>
          <rect x="88" y="62" width="28" height="26" rx="3" fill={CREAM} stroke={MAROON} strokeWidth="2" />
          <path d="M88 72 H116 M102 62 V72" stroke={MAROON} strokeWidth="2" />
        </g>

        <g className="wc-item" style={{ "--d": "0.5s" }}>
          <path d="M120 70 H146 L149 90 H117 Z" fill={MAROON} />
          <path d="M127 70 q6 -12 12 0" fill="none" stroke={MAROON} strokeWidth="2" strokeLinecap="round" />
          <circle cx="133" cy="80" r="3" fill={CREAM} />
        </g>

        <g className="wc-item" style={{ "--d": "1s" }}>
          <rect x="152" y="64" width="14" height="28" rx="4" fill={BLUSH} stroke={MAROON} strokeWidth="2" />
          <rect x="155" y="58" width="8" height="8" rx="2" fill={MAROON} />
        </g>

        <path
          d="M46 58 H64 L72 84"
          fill="none"
          stroke={MAROON}
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <path d="M68 84 H180 L166 136 H82 Z" fill={MAROON} />
        <path d="M76 100 H172 M79 114 H166" stroke={CREAM} strokeWidth="2" opacity="0.35" />
        <path d="M96 84 L100 136 M124 84 V136 M152 84 L148 136" stroke={CREAM} strokeWidth="2" opacity="0.2" />

        <circle cx="96" cy="150" r="9" fill={MAROON} />
        <circle cx="96" cy="150" r="3.5" fill={CREAM} />
        <circle cx="152" cy="150" r="9" fill={MAROON} />
        <circle cx="152" cy="150" r="3.5" fill={CREAM} />
      </g>

      <g transform="translate(196 54)">
        <g className="wc-tag">
          <path d="M0 0 V10" stroke={MAROON} strokeWidth="2" strokeLinecap="round" />
          <rect x="-17" y="10" width="34" height="24" rx="6" fill={CREAM} stroke={MAROON} strokeWidth="2" />
          <circle cx="0" cy="15" r="1.8" fill={MAROON} />
          <text
            x="0"
            y="28"
            textAnchor="middle"
            fontSize="11"
            fontWeight="800"
            fill={MAROON}
            fontFamily="inherit"
          >
            -20%
          </text>
        </g>
      </g>
    </svg>
  );
}

// Empty-state / onboarding hero for people who haven't joined a group yet.
// No card: the scene sits directly on the page, followed by a headline and a
// full-width primary button (the standard mobile onboarding layout).
// First time: "Welcome, Name!"  After that: "Good to have you back, Name!"
export default function WelcomeCard({
  name,
  onAction,
  pulsing = true,
  actionLabel = "Browse products",
}) {
  const { user } = useAuth();
  const userId = user?.id;

  const [returning, setReturning] = useState(false);

  // Remembers which user has already been checked, so a repeated effect run
  // (React StrictMode in development) can't read the flag we just saved and
  // wrongly turn a brand-new member into a "returning" one.
  const checkedFor = useRef(null);

  useEffect(() => {
    if (userId == null) return;
    if (checkedFor.current === userId) return;

    checkedFor.current = userId;

    const alreadyWelcomed = hasBeenWelcomed({ id: userId });
    setReturning(alreadyWelcomed);
    markWelcomed({ id: userId });
  }, [userId]);

  const greeting = returning ? "Good to have you back" : "Welcome";

  return (
    <section className="flex flex-col items-center px-2 pb-1 pt-2 text-center">
      <style>{ILLUSTRATION_STYLES}</style>

      <BuyingIllustration />

      <h2
        className="wc-rise mt-1 text-[22px] font-extrabold leading-tight tracking-tight text-text"
        style={{ "--d": "0.1s" }}
      >
        {name ? `${greeting}, ${name}!` : `${greeting}!`}
      </h2>
      <p
        className="wc-rise mt-1.5 max-w-[16rem] text-sm leading-5 text-text-muted"
        style={{ "--d": "0.2s" }}
      >
        Pick a product, join a buying group and pay less together.
      </p>

      <button
        type="button"
        onClick={onAction}
        style={{ "--d": "0.3s" }}
        className={`wc-rise mt-4 flex h-11 items-center justify-center gap-2 rounded-full bg-primary-dark px-7 text-sm font-bold text-white transition active:scale-[0.98] active:opacity-90 ${
          pulsing ? "wc-pulse" : ""
        }`}
      >
        <ShoppingBag size={17} />
        {actionLabel}
      </button>
    </section>
  );
}