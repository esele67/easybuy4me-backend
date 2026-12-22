import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ShoppingBag } from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import { hasBeenWelcomed, markWelcomed } from "../../utils/onboarding";

const STYLES = `
  @keyframes lw-pulse {
    0%   { box-shadow: 0 0 0 0 rgb(109 2 3 / 0.5); }
    70%  { box-shadow: 0 0 0 18px rgb(109 2 3 / 0); }
    100% { box-shadow: 0 0 0 0 rgb(109 2 3 / 0); }
  }
  @keyframes lw-bob {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(6px); }
  }
  @keyframes lw-cart {
    0%, 100% { transform: translateY(0) rotate(0deg); }
    50% { transform: translateY(-3px) rotate(-1deg); }
  }
  @keyframes lw-drop {
    0%   { transform: translateY(-70px); opacity: 0; }
    12%  { opacity: 1; }
    28%  { transform: translateY(0); }
    34%  { transform: translateY(-5px); }
    40%  { transform: translateY(0); }
    85%  { transform: translateY(0); opacity: 1; }
    100% { transform: translateY(0); opacity: 0; }
  }
  @keyframes lw-swing {
    0%, 100% { transform: rotate(-9deg); }
    50% { transform: rotate(9deg); }
  }
  @keyframes lw-float {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-5px); }
  }
  @keyframes lw-twinkle {
    0%, 100% { opacity: 0.2; transform: scale(0.6); }
    50% { opacity: 1; transform: scale(1); }
  }
  @keyframes lw-ring {
    0%   { transform: scale(0.85); opacity: 0.6; }
    100% { transform: scale(1.5); opacity: 0; }
  }

  .lw-pulse { animation: lw-pulse 1.8s ease-out infinite; }
  .lw-bob { animation: lw-bob 1.4s ease-in-out infinite; }

  .lw-art * { transform-box: fill-box; }
  .lw-cart { animation: lw-cart 2.6s ease-in-out infinite; transform-origin: 50% 100%; }
  .lw-item { animation: lw-drop 4.2s ease-in infinite; animation-delay: var(--d, 0s); }
  .lw-tag { animation: lw-swing 2.4s ease-in-out infinite; transform-origin: 50% 0%; }
  .lw-person { animation: lw-float 2.6s ease-in-out infinite; animation-delay: var(--d, 0s); }
  .lw-spark { animation: lw-twinkle 2.2s ease-in-out infinite; animation-delay: var(--d, 0s); transform-origin: 50% 50%; }
  .lw-ring { animation: lw-ring 2.4s ease-out infinite; animation-delay: var(--d, 0s); transform-origin: 50% 50%; }

  @media (prefers-reduced-motion: reduce) {
    .lw-pulse, .lw-bob, .lw-cart, .lw-tag, .lw-person, .lw-spark, .lw-ring { animation: none; }
    .lw-item { animation: none; opacity: 1; }
  }
`;

const MAROON = "var(--color-primary-dark, #6d0203)";
const BLUSH = "var(--color-blush, #f4d3d1)";
const CREAM = "var(--color-cream, #f6efe7)";

function Person({ x, y, delay }) {
  return (
    <g className="lw-person" style={{ "--d": delay }}>
      <circle cx={x} cy={y} r="14" fill={BLUSH} stroke={MAROON} strokeWidth="2" />
      <circle cx={x} cy={y - 3} r="4.5" fill={MAROON} />
      <path d={`M${x - 8} ${y + 10} q8 -9 16 0`} fill={MAROON} />
    </g>
  );
}

function Sparkle({ x, y, delay, size = 6 }) {
  return (
    <path
      className="lw-spark"
      style={{ "--d": delay }}
      d={`M${x} ${y - size} L${x + size * 0.3} ${y - size * 0.3} L${x + size} ${y} L${x + size * 0.3} ${y + size * 0.3} L${x} ${y + size} L${x - size * 0.3} ${y + size * 0.3} L${x - size} ${y} L${x - size * 0.3} ${y - size * 0.3} Z`}
      fill={MAROON}
    />
  );
}

// Products drop into a cart while a group of buyers looks on.
function BuyingIllustration() {
  return (
    <svg
      viewBox="0 0 240 190"
      role="img"
      aria-label="Shopping cart filling with products while a group of buyers saves together"
      className="lw-art h-auto w-full max-w-[17rem]"
    >
      <ellipse cx="120" cy="104" rx="104" ry="76" fill={BLUSH} opacity="0.55" />
      <ellipse cx="122" cy="170" rx="62" ry="6" fill={MAROON} opacity="0.12" />

      <g>
        <circle
          className="lw-ring"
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

      <g className="lw-cart">
        <g className="lw-item" style={{ "--d": "0s" }}>
          <rect x="88" y="62" width="28" height="26" rx="3" fill={CREAM} stroke={MAROON} strokeWidth="2" />
          <path d="M88 72 H116 M102 62 V72" stroke={MAROON} strokeWidth="2" />
        </g>

        <g className="lw-item" style={{ "--d": "0.5s" }}>
          <path d="M120 70 H146 L149 90 H117 Z" fill={MAROON} />
          <path d="M127 70 q6 -12 12 0" fill="none" stroke={MAROON} strokeWidth="2" strokeLinecap="round" />
          <circle cx="133" cy="80" r="3" fill={CREAM} />
        </g>

        <g className="lw-item" style={{ "--d": "1s" }}>
          <rect x="152" y="64" width="14" height="28" rx="4" fill={BLUSH} stroke={MAROON} strokeWidth="2" />
          <rect x="155" y="58" width="8" height="8" rx="2" fill={MAROON} />
        </g>

        <path d="M46 58 H64 L72 84" fill="none" stroke={MAROON} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />

        <path d="M68 84 H180 L166 136 H82 Z" fill={MAROON} />
        <path d="M76 100 H172 M79 114 H166" stroke={CREAM} strokeWidth="2" opacity="0.35" />
        <path d="M96 84 L100 136 M124 84 V136 M152 84 L148 136" stroke={CREAM} strokeWidth="2" opacity="0.2" />

        <circle cx="96" cy="150" r="9" fill={MAROON} />
        <circle cx="96" cy="150" r="3.5" fill={CREAM} />
        <circle cx="152" cy="150" r="9" fill={MAROON} />
        <circle cx="152" cy="150" r="3.5" fill={CREAM} />
      </g>

      <g transform="translate(196 54)">
        <g className="lw-tag">
          <path d="M0 0 V10" stroke={MAROON} strokeWidth="2" strokeLinecap="round" />
          <rect x="-17" y="10" width="34" height="24" rx="6" fill={CREAM} stroke={MAROON} strokeWidth="2" />
          <circle cx="0" cy="15" r="1.8" fill={MAROON} />
          <text x="0" y="28" textAnchor="middle" fontSize="11" fontWeight="800" fill={MAROON} fontFamily="inherit">
            -20%
          </text>
        </g>
      </g>
    </svg>
  );
}

// Shown on the Group Leader dashboard: always for a leader with no group yet,
// and once per login for everyone else.
export default function LeaderWelcomeCard({
  name,
  actionTo = "/group-leader/browse",
  actionLabel = "Browse products",
  hasGroups = false,
}) {
  const { user } = useAuth();
  const userId = user?.id;

  const [returning, setReturning] = useState(false);

  // Checked once per user, so a repeated effect run (React StrictMode in
  // development) can't read the flag it just saved.
  const checkedFor = useRef(null);

  useEffect(() => {
    if (userId == null) return;
    if (checkedFor.current === userId) return;

    checkedFor.current = userId;
    setReturning(hasBeenWelcomed({ id: userId }));
    markWelcomed({ id: userId });
  }, [userId]);

  const greeting = returning ? "Good to have you back" : "Welcome";

  return (
    <section className="flex flex-col items-center rounded-3xl bg-white px-6 py-8 text-center shadow-[0_1px_2px_rgba(0,0,0,0.05)] sm:py-10">
      <style>{STYLES}</style>

      <BuyingIllustration />

      <h2 className="mt-4 text-2xl font-extrabold text-text">
        {name ? `${greeting}, ${name}!` : `${greeting}!`}
      </h2>
      <p className="mt-1 text-base font-bold text-primary-dark">
        What will your group buy?
      </p>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-text-muted">
        {hasGroups
          ? "Ready for the next one? Pick a product, set up a group and invite buyers."
          : "You don't lead a group yet. Pick a product, set up a group and invite buyers to start saving together."}
      </p>

      <Link
        to={actionTo}
        className="lw-pulse mt-6 flex h-12 items-center justify-center gap-2 rounded-xl bg-primary-dark px-6 text-base font-bold text-white transition active:scale-[0.98]"
      >
        <ShoppingBag size={18} />
        {actionLabel}
      </Link>

      <ArrowDown
        size={22}
        aria-hidden="true"
        className="lw-bob mt-4 text-primary"
      />
    </section>
  );
}