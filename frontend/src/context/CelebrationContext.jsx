import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Star, X } from "lucide-react";

import { useAuth } from "./AuthContext";

const CelebrationContext = createContext(null);

const MAROON = "var(--color-primary-dark, #6b0f12)";
const BLUSH = "var(--color-blush, #f6dcdc)";
const CREAM = "var(--color-cream, #fbf5ee)";
const GOLD = "#f5b335";

const STYLES = `
  @keyframes cm-backdrop { from { opacity: 0; } to { opacity: 1; } }
  @keyframes cm-sheet {
    from { opacity: 0; transform: translateY(48px) scale(0.98); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  @keyframes cm-pop {
    0% { transform: scale(0) rotate(-25deg); opacity: 0; }
    60% { transform: scale(1.15) rotate(4deg); opacity: 1; }
    100% { transform: scale(1) rotate(0deg); opacity: 1; }
  }
  @keyframes cm-ring {
    0% { transform: scale(0.8); opacity: 0.6; }
    100% { transform: scale(1.7); opacity: 0; }
  }
  @keyframes cm-float {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-6px); }
  }
  @keyframes cm-twinkle {
    0%, 100% { opacity: 0.2; transform: scale(0.6); }
    50% { opacity: 1; transform: scale(1); }
  }
  @keyframes cm-coin {
    0% { transform: translateY(-70px); opacity: 0; }
    15% { opacity: 1; }
    70% { transform: translateY(0); opacity: 1; }
    100% { transform: translateY(8px); opacity: 0; }
  }
  @keyframes cm-draw { from { stroke-dashoffset: 60; } to { stroke-dashoffset: 0; } }
  @keyframes cm-spin { to { transform: rotate(360deg); } }
  @keyframes cm-drive {
    from { transform: translateX(-170px); }
    to { transform: translateX(0); }
  }
  @keyframes cm-bob {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-2px); }
  }
  @keyframes cm-road { to { stroke-dashoffset: -28; } }
  @keyframes cm-fly {
    0%, 100% { transform: translate(0, 0) rotate(0deg); }
    50% { transform: translate(8px, -9px) rotate(3deg); }
  }
  @keyframes cm-trail { to { stroke-dashoffset: -20; } }
  @keyframes cm-confetti {
    0% { transform: translateY(-24px) rotate(0deg); opacity: 0; }
    10% { opacity: 1; }
    100% { transform: translateY(300px) rotate(560deg); opacity: 0; }
  }

  .cm-backdrop { animation: cm-backdrop 0.25s ease-out both; }
  .cm-sheet { animation: cm-sheet 0.45s cubic-bezier(0.22, 1, 0.36, 1) both; }

  .cm-art * { transform-box: fill-box; }
  .cm-pop { animation: cm-pop 0.7s cubic-bezier(0.22, 1, 0.36, 1) 0.15s both; transform-origin: 50% 50%; }
  .cm-ring { animation: cm-ring 2.2s ease-out infinite; transform-origin: 50% 50%; }
  .cm-float { animation: cm-float 2.6s ease-in-out infinite; animation-delay: var(--d, 0s); }
  .cm-spark { animation: cm-twinkle 2.2s ease-in-out infinite; animation-delay: var(--d, 0s); transform-origin: 50% 50%; }
  .cm-coin { animation: cm-coin 2.6s ease-in infinite; animation-delay: var(--d, 0s); }
  .cm-draw { stroke-dasharray: 60; stroke-dashoffset: 0; animation: cm-draw 0.7s ease-out 0.45s both; }
  .cm-spin { animation: cm-spin 18s linear infinite; transform-origin: 50% 50%; }
  .cm-drive { animation: cm-drive 1.1s cubic-bezier(0.22, 1, 0.36, 1) both; }
  .cm-bob { animation: cm-bob 0.6s ease-in-out infinite; }
  .cm-road { animation: cm-road 0.8s linear infinite; }
  .cm-fly { animation: cm-fly 3s ease-in-out infinite; transform-origin: 50% 50%; }
  .cm-trail { animation: cm-trail 1.2s linear infinite; }
  .cm-wheel { animation: cm-spin 0.7s linear infinite; transform-origin: 50% 50%; }
  .cm-confetti {
    position: absolute;
    top: 0;
    animation: cm-confetti var(--t, 3s) linear infinite;
    animation-delay: var(--d, 0s);
  }

  @media (prefers-reduced-motion: reduce) {
    .cm-backdrop, .cm-sheet, .cm-pop, .cm-ring, .cm-float, .cm-spark, .cm-coin,
    .cm-draw, .cm-spin, .cm-drive, .cm-bob, .cm-road, .cm-fly, .cm-trail, .cm-wheel { animation: none; }
    .cm-confetti { display: none; }
  }
`;

/* ------------------------------ Illustrations ------------------------------ */

function Person({ x, y, delay = "0s" }) {
  return (
    <g className="cm-float" style={{ "--d": delay }}>
      <circle cx={x} cy={y} r="13" fill={BLUSH} stroke={MAROON} strokeWidth="2" />
      <circle cx={x} cy={y - 3} r="4.2" fill={MAROON} />
      <path d={`M${x - 7.5} ${y + 9} q7.5 -9 15 0`} fill={MAROON} />
    </g>
  );
}

function Sparkle({ x, y, delay = "0s", size = 6, color = MAROON }) {
  const s = size;
  return (
    <path
      className="cm-spark"
      style={{ "--d": delay }}
      d={`M${x} ${y - s} L${x + s * 0.3} ${y - s * 0.3} L${x + s} ${y} L${x + s * 0.3} ${y + s * 0.3} L${x} ${y + s} L${x - s * 0.3} ${y + s * 0.3} L${x - s} ${y} L${x - s * 0.3} ${y - s * 0.3} Z`}
      fill={color}
    />
  );
}

function SceneFrame({ label, children }) {
  return (
    <svg
      viewBox="0 0 240 180"
      role="img"
      aria-label={label}
      className="cm-art mx-auto h-auto w-full max-w-[12rem]"
    >
      <ellipse cx="120" cy="100" rx="104" ry="70" fill={CREAM} opacity="0.7" />
      {children}
    </svg>
  );
}

function FirstGroupScene() {
  return (
    <SceneFrame label="A gold star badge with a group of buyers celebrating">
      <circle className="cm-ring" cx="120" cy="78" r="34" fill="none" stroke={MAROON} strokeWidth="2" />
      <path d="M100 104 L92 138 L108 128 L116 142 L120 108 Z" fill={MAROON} opacity="0.85" />
      <path d="M140 104 L148 138 L132 128 L124 142 L120 108 Z" fill={MAROON} opacity="0.85" />
      <g className="cm-pop">
        <circle cx="120" cy="78" r="38" fill={MAROON} />
        <circle cx="120" cy="78" r="31" fill="none" stroke={CREAM} strokeWidth="1.5" opacity="0.5" />
        <g transform="translate(120 79) scale(1.25)">
          <polygon
            points="0,-18 4.41,-6.07 17.1,-5.56 7.13,2.32 10.58,14.56 0,7.5 -10.58,14.56 -7.13,2.32 -17.1,-5.56 -4.41,-6.07"
            fill={GOLD}
          />
        </g>
      </g>
      <Person x={44} y={132} delay="0.2s" />
      <Person x={196} y={132} delay="0.5s" />
      <Person x={120} y={160} delay="0s" />
      <Sparkle x={36} y={56} delay="0s" size={7} color={GOLD} />
      <Sparkle x={206} y={50} delay="0.6s" size={6} />
      <Sparkle x={60} y={102} delay="1.2s" size={5} />
      <Sparkle x={188} y={96} delay="0.9s" size={5} color={GOLD} />
    </SceneFrame>
  );
}

// A new group badge with a "+" and buyers gathering around it.
function GroupCreatedScene() {
  return (
    <SceneFrame label="A new group badge with buyers gathering around it">
      <g className="cm-spin">
        <circle cx="120" cy="68" r="58" fill="none" stroke={MAROON} strokeWidth="2" strokeDasharray="3 9" strokeLinecap="round" opacity="0.5" />
      </g>
      <circle className="cm-ring" cx="120" cy="68" r="40" fill="none" stroke={MAROON} strokeWidth="2" />

      <g className="cm-pop">
        <circle cx="120" cy="68" r="40" fill={MAROON} />

        {/* three buyers inside the badge */}
        <circle cx="98" cy="62" r="6.5" fill={CREAM} opacity="0.7" />
        <path d="M86 88 q12 -17 24 0 z" fill={CREAM} opacity="0.7" />
        <circle cx="142" cy="62" r="6.5" fill={CREAM} opacity="0.7" />
        <path d="M130 88 q12 -17 24 0 z" fill={CREAM} opacity="0.7" />
        <circle cx="120" cy="56" r="8.5" fill={CREAM} />
        <path d="M104 90 q16 -23 32 0 z" fill={CREAM} />

        {/* gold "+" badge */}
        <circle cx="158" cy="34" r="14" fill={GOLD} stroke={CREAM} strokeWidth="3" />
        <path className="cm-draw" d="M151.5 34 h13 M158 27.5 v13" fill="none" stroke={MAROON} strokeWidth="3.4" strokeLinecap="round" />
      </g>

      <g className="cm-float">
        <rect x="64" y="128" width="112" height="26" rx="13" fill={GOLD} stroke={MAROON} strokeWidth="2" />
        <text x="120" y="145.5" textAnchor="middle" fontSize="12" fontWeight="800" fill={MAROON} fontFamily="inherit" letterSpacing="1">
          NEW GROUP
        </text>
      </g>

      <Person x={36} y={150} delay="0.2s" />
      <Person x={204} y={150} delay="0.5s" />

      <Sparkle x={40} y={52} delay="0s" size={7} color={GOLD} />
      <Sparkle x={204} y={96} delay="0.6s" size={6} />
      <Sparkle x={56} y={104} delay="1.2s" size={5} color={GOLD} />
    </SceneFrame>
  );
}

function PaymentScene() {
  return (
    <SceneFrame label="Coins dropping into a wallet">
      {[
        ["96", "0s"],
        ["120", "0.8s"],
        ["144", "1.6s"],
      ].map(([x, d]) => (
        <g key={x} className="cm-coin" style={{ "--d": d }}>
          <circle cx={x} cy="60" r="11" fill={GOLD} stroke={MAROON} strokeWidth="2" />
          <text x={x} y="64.5" textAnchor="middle" fontSize="12" fontWeight="800" fill={MAROON} fontFamily="inherit">
            ₦
          </text>
        </g>
      ))}
      <rect x="58" y="84" width="124" height="76" rx="14" fill={MAROON} />
      <path d="M58 100 h124" stroke={CREAM} strokeWidth="2" opacity="0.25" />
      <rect x="136" y="108" width="46" height="26" rx="9" fill={BLUSH} stroke={CREAM} strokeWidth="2" />
      <circle cx="150" cy="121" r="4" fill={MAROON} />
      <g className="cm-pop">
        <circle cx="182" cy="86" r="18" fill={GOLD} stroke={CREAM} strokeWidth="3" />
        <path className="cm-draw" d="M174 86 l6 6 l11 -12" fill="none" stroke={MAROON} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <Sparkle x={44} y={64} delay="0s" size={7} color={GOLD} />
      <Sparkle x={204} y={140} delay="0.8s" size={6} />
    </SceneFrame>
  );
}

function FullyPaidScene() {
  return (
    <SceneFrame label="A large check mark with the words paid in full">
      <g className="cm-spin">
        <circle cx="120" cy="76" r="60" fill="none" stroke={MAROON} strokeWidth="2" strokeDasharray="3 9" strokeLinecap="round" opacity="0.5" />
      </g>
      <circle className="cm-ring" cx="120" cy="76" r="44" fill="none" stroke={MAROON} strokeWidth="2" />
      <g className="cm-pop">
        <circle cx="120" cy="76" r="44" fill={MAROON} />
        <path className="cm-draw" d="M98 77 l15 15 l29 -31" fill="none" stroke={CREAM} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g className="cm-float">
        <rect x="68" y="130" width="104" height="26" rx="13" fill={GOLD} stroke={MAROON} strokeWidth="2" />
        <text x="120" y="147.5" textAnchor="middle" fontSize="12" fontWeight="800" fill={MAROON} fontFamily="inherit" letterSpacing="1">
          PAID IN FULL
        </text>
      </g>
      <Sparkle x={42} y={48} delay="0s" size={7} color={GOLD} />
      <Sparkle x={200} y={42} delay="0.5s" size={6} />
      <Sparkle x={196} y={108} delay="1s" size={5} color={GOLD} />
      <Sparkle x={46} y={110} delay="1.4s" size={5} />
    </SceneFrame>
  );
}

function OrderScene() {
  return (
    <SceneFrame label="A delivery truck driving in with a package">
      <path className="cm-road" d="M20 158 H220" stroke={MAROON} strokeWidth="3" strokeDasharray="14 14" strokeLinecap="round" opacity="0.35" />
      <g className="cm-drive">
        <g className="cm-bob">
          <rect x="44" y="84" width="96" height="56" rx="7" fill={CREAM} stroke={MAROON} strokeWidth="2.5" />
          <g transform="translate(92 112)">
            <rect x="-14" y="-12" width="28" height="24" rx="3" fill={BLUSH} stroke={MAROON} strokeWidth="2" />
            <path d="M-14 -3 H14 M0 -12 V-3" stroke={MAROON} strokeWidth="2" />
          </g>
          <path d="M140 100 H164 L180 120 V140 H140 Z" fill={MAROON} />
          <path d="M148 106 H162 L172 120 H148 Z" fill={BLUSH} />
          <circle cx="70" cy="142" r="11" fill={MAROON} />
          <circle cx="70" cy="142" r="4" fill={CREAM} />
          <circle cx="158" cy="142" r="11" fill={MAROON} />
          <circle cx="158" cy="142" r="4" fill={CREAM} />
        </g>
      </g>
      <g className="cm-pop">
        <circle cx="190" cy="60" r="19" fill={GOLD} stroke={MAROON} strokeWidth="2.5" />
        <path className="cm-draw" d="M181 60 l7 7 l12 -14" fill="none" stroke={MAROON} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <Sparkle x={40} y={56} delay="0s" size={7} color={GOLD} />
      <Sparkle x={104} y={44} delay="0.7s" size={5} />
    </SceneFrame>
  );
}

// A wheel whose spokes turn while the rider is on the road.
function Wheel({ cx }) {
  return (
    <g className="cm-wheel">
      <circle cx={cx} cy="142" r="15" fill={CREAM} stroke={MAROON} strokeWidth="6" />
      <path d={`M${cx - 10} 142 h20 M${cx} 132 v20`} stroke={MAROON} strokeWidth="2" strokeLinecap="round" />
      <circle cx={cx} cy="142" r="3.5" fill={GOLD} />
    </g>
  );
}

// A delivery rider on a motorbike carrying the member's parcel.
function RiderScene() {
  return (
    <SceneFrame label="A delivery rider on a motorbike carrying your parcel">
      <path className="cm-road" d="M16 162 H224" stroke={MAROON} strokeWidth="3" strokeDasharray="14 14" strokeLinecap="round" opacity="0.35" />
      <path className="cm-trail" d="M14 96 H40 M6 112 H34 M18 128 H38" stroke={MAROON} strokeWidth="3" strokeDasharray="12 8" strokeLinecap="round" opacity="0.4" />

      <g className="cm-drive">
        <g className="cm-bob">
          {/* parcel strapped behind the rider */}
          <rect x="50" y="76" width="42" height="38" rx="5" fill={GOLD} stroke={MAROON} strokeWidth="2.5" />
          <path d="M50 88 H92 M71 76 V88" stroke={MAROON} strokeWidth="2.5" />
          <path d="M52 118 H98" stroke={MAROON} strokeWidth="5" strokeLinecap="round" />

          {/* body of the bike */}
          <path d="M70 142 L88 120 H126 L140 134 H158 L170 108" fill="none" stroke={MAROON} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M92 120 H128 L138 134 H100 Z" fill={MAROON} />
          <path d="M162 108 H178" stroke={MAROON} strokeWidth="5" strokeLinecap="round" />
          <circle cx="175" cy="116" r="5" fill={GOLD} stroke={MAROON} strokeWidth="2" />

          {/* rider */}
          <path d="M108 112 L134 116 L142 134" fill="none" stroke={MAROON} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M108 112 L122 80" stroke={MAROON} strokeWidth="17" strokeLinecap="round" />
          <path d="M120 88 L142 102 L164 108" fill="none" stroke={MAROON} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="129" cy="63" r="14" fill={MAROON} />
          <path d="M131 60 h11 a13 13 0 0 1 1 8 h-12 z" fill={BLUSH} />
        </g>
        <Wheel cx={70} />
        <Wheel cx={162} />
      </g>

      <g className="cm-pop">
        <circle cx="196" cy="54" r="19" fill={GOLD} stroke={MAROON} strokeWidth="2.5" />
        <path className="cm-draw" d="M187 54 l7 7 l12 -14" fill="none" stroke={MAROON} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <Sparkle x={40} y={52} delay="0s" size={7} color={GOLD} />
      <Sparkle x={92} y={36} delay="0.7s" size={5} />
      <Sparkle x={212} y={102} delay="1.1s" size={5} color={GOLD} />
    </SceneFrame>
  );
}

function WithdrawalScene() {
  return (
    <SceneFrame label="A paper plane carrying your request away">
      <path className="cm-trail" d="M40 136 C80 130 96 100 138 80" fill="none" stroke={MAROON} strokeWidth="2.5" strokeDasharray="4 7" strokeLinecap="round" opacity="0.5" />
      <g className="cm-fly">
        <path d="M130 84 L192 54 L170 122 L156 98 Z" fill={MAROON} />
        <path d="M130 84 L156 98 L192 54 Z" fill={BLUSH} stroke={MAROON} strokeWidth="2" strokeLinejoin="round" />
        <path d="M156 98 L152 114 L162 104" fill="none" stroke={CREAM} strokeWidth="2" strokeLinejoin="round" />
      </g>
      <g className="cm-pop">
        <rect x="52" y="124" width="68" height="40" rx="10" fill={CREAM} stroke={MAROON} strokeWidth="2.5" />
        <path d="M52 132 l34 20 l34 -20" fill="none" stroke={MAROON} strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx="120" cy="124" r="12" fill={GOLD} stroke={MAROON} strokeWidth="2.5" />
        <path className="cm-draw" d="M114 124 l4 4 l8 -9" fill="none" stroke={MAROON} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <Sparkle x={200} y={128} delay="0.4s" size={5} />
      <Sparkle x={44} y={64} delay="1s" size={6} color={GOLD} />
    </SceneFrame>
  );
}

const SCENES = {
  first_group: FirstGroupScene,
  group_joined: FirstGroupScene,
  group_created: GroupCreatedScene,
  first_payment: PaymentScene,
  payment: PaymentScene,
  fully_paid: FullyPaidScene,
  order_placed: OrderScene,
  my_order_placed: RiderScene,
  withdrawal_requested: WithdrawalScene,
};

/* --------------------------------- Content --------------------------------- */

function getContent(type, data, name) {
  const who = name || "there";
  const group = data.groupName || "your group";

  const content = {
    first_group: {
      eyebrow: "Achievement unlocked",
      title: `Congratulations, ${who}!`,
      heading: "You've joined your first group",
      message: `You just joined ${group}. Buying together unlocks bulk prices nobody gets on their own, and you're now part of it.`,
      steps: [
        "Pay your share to secure your spot",
        "The group fills up and the order is placed",
        "Your goods are delivered to you",
      ],
      action: "Make my first contribution",
      to: data.actionTo || "/member/contributions",
    },
    group_joined: {
      eyebrow: "You're in",
      title: `Congratulations, ${who}!`,
      heading: `You've joined ${group}`,
      message:
        "Buying together unlocks a better price. Pay your share to secure your place in the group.",
      steps: [
        "Pay your share to secure your place",
        "The group fills up and the order is placed",
        "Your goods are delivered to you",
      ],
      action: "Make a payment",
      to: data.actionTo || "/member/contributions",
    },
    group_created: {
      eyebrow: "Group request sent",
      title: `Congratulations, ${who}!`,
      heading: "Your group request is in",
      message: `${group} has been sent to Admin for approval. Once it is approved, buyers can join and you will be added as the first member.`,
      steps: [
        "Admin sets the group price and approves it",
        "Invite buyers to join your group",
        "The group fills up and the order is placed",
      ],
      action: "View my group",
      to: data.actionTo || "/group-leader/groups",
    },
    first_payment: {
      eyebrow: "First payment",
      title: `Great start, ${who}!`,
      heading: "Your first payment is in",
      message: data.amount
        ? `We received your payment of ${data.amount} for ${group}. It is now waiting for admin verification.`
        : `We received your payment for ${group}. It is now waiting for admin verification.`,
      follow: "Once it is confirmed, it moves to Confirmed in your history.",
      action: "View my groups",
      to: "/member/groups",
    },
    payment: {
      eyebrow: "Payment submitted",
      title: `Thank you, ${who}!`,
      heading: "Payment submitted",
      message: `Your payment for ${group} is waiting for admin verification.`,
      action: "Done",
    },
    fully_paid: {
      eyebrow: "Fully paid",
      title: `Well done, ${who}!`,
      heading: "Full payment submitted",
      message: `You've covered everything you owe for ${group}. Once an admin verifies it, you're all set.`,
      follow: "Sit tight. We'll keep you posted when the group order is placed.",
      action: "View my groups",
      to: "/member/groups",
    },
    order_placed: {
      eyebrow: "Order placed",
      title: "Order placed!",
      heading: `The order for ${group} is in`,
      message: "The supplier has the order. Members can now follow it through delivery.",
      action: "Track deliveries",
      to: data.actionTo,
    },
    // A member or group leader placing their OWN order.
    my_order_placed: {
      eyebrow: "Order confirmed",
      title: "Your Order Has Been Placed!",
      heading: data.reference ? `Order ${data.reference}` : group,
      message:
        "Your order has been placed successfully. You can now visit your orders page to follow its progress and stay updated on your delivery.",
      action: "Track My Order",
      to: data.actionTo || "/member/orders",
      dismiss: "Close",
    },
    withdrawal_requested: {
      eyebrow: "Request received",
      title: "Request sent",
      heading: "We've got your withdrawal request",
      message: `Your request to leave ${group} is with the team for review.`,
      follow: "You'll be notified as soon as a decision is made.",
      action: "Got it",
      calm: true,
    },
  };

  const base = content[type] || content.payment;

  return {
    ...base,
    action: data.actionLabel || base.action,
    to: base.to,
  };
}

/* --------------------------------- Confetti -------------------------------- */

const CONFETTI_COLORS = [MAROON, GOLD, "#e3a3a3", "#ffffff", "#b0474b"];

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 26 }, (_, index) => ({
        left: (index * 37 + 11) % 100,
        delay: ((index * 13) % 20) / 10,
        duration: 2.6 + ((index * 7) % 14) / 10,
        size: 6 + ((index * 5) % 7),
        color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
        round: index % 3 === 0,
      })),
    []
  );

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {pieces.map((piece, index) => (
        <span
          key={index}
          className="cm-confetti"
          style={{
            left: `${piece.left}%`,
            width: piece.size,
            height: piece.round ? piece.size : piece.size * 1.6,
            borderRadius: piece.round ? "9999px" : "2px",
            backgroundColor: piece.color,
            "--d": `${piece.delay}s`,
            "--t": `${piece.duration}s`,
          }}
        />
      ))}
    </div>
  );
}

/* ---------------------------------- Modal ---------------------------------- */

function CelebrationModal({ celebration, name, onClose, onAction }) {
  const titleId = useId();
  const buttonRef = useRef(null);

  const { type, data } = celebration;
  const content = getContent(type, data, name);
  const Scene = SCENES[type] || PaymentScene;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const handleKey = (event) => event.key === "Escape" && onClose();

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKey);
    buttonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  return (
    <div
      className="cm-backdrop fixed inset-0 z-[90] flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <style>{STYLES}</style>

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="cm-sheet relative max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-3xl border border-line bg-cream shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 z-10 rounded-full bg-white/80 p-2 text-text-muted transition hover:bg-white hover:text-primary"
        >
          <X size={18} />
        </button>

        <div className="relative bg-gradient-to-b from-blush to-cream px-4 pb-0 pt-7">
          {!content.calm && <Confetti />}
          <Scene />
        </div>

        <div className="px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-dark px-3 py-1 text-xs font-bold text-white">
            <Star size={12} fill="currentColor" />
            {content.eyebrow}
          </span>

          <h2 id={titleId} className="mt-2 text-xl font-extrabold text-text">
            {content.title}
          </h2>
          <p className="mt-1 text-sm font-bold text-primary-dark">{content.heading}</p>
          <p className="mx-auto mt-2 max-w-xs text-xs leading-relaxed text-text-muted">
            {content.message}
          </p>

          {content.steps && (
            <ol className="mx-auto mt-3 max-w-xs space-y-1.5 text-left">
              {content.steps.map((step, index) => (
                <li
                  key={step}
                  className="flex items-center gap-3 rounded-xl border border-line bg-white p-3 text-sm font-semibold text-text"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-dark text-xs font-extrabold text-white">
                    {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          )}

          {content.follow && (
            <p className="mx-auto mt-3 max-w-xs rounded-xl bg-white p-2.5 text-xs font-semibold text-primary-dark">
              {content.follow}
            </p>
          )}

          <div className="mt-4 flex flex-col gap-1.5">
            <button
              ref={buttonRef}
              type="button"
              onClick={() => onAction(content.to)}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary-dark px-6 text-base font-bold text-white transition hover:opacity-90 active:scale-[0.98]"
            >
              {content.action}
              {content.to && <ArrowRight size={18} />}
            </button>

            {content.to && (
              <button
                type="button"
                onClick={onClose}
                className="h-11 rounded-xl text-sm font-semibold text-text-muted transition hover:text-primary"
              >
                {content.dismiss || "Maybe later"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------- Provider -------------------------------- */

export function CelebrationProvider({ children }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [celebration, setCelebration] = useState(null);

  const firstName = user?.full_name?.trim().split(/\s+/)[0] || "";

  const celebrate = useCallback((type, data = {}) => {
    setCelebration({ type, data });
  }, []);

  const close = useCallback(() => setCelebration(null), []);

  const handleAction = useCallback(
    (to) => {
      setCelebration(null);
      if (to) navigate(to);
    },
    [navigate]
  );

  const value = useMemo(() => ({ celebrate }), [celebrate]);

  return (
    <CelebrationContext.Provider value={value}>
      {children}

      {celebration && (
        <CelebrationModal
          celebration={celebration}
          name={firstName}
          onClose={close}
          onAction={handleAction}
        />
      )}
    </CelebrationContext.Provider>
  );
}

export function useCelebration() {
  const context = useContext(CelebrationContext);

  if (!context) {
    throw new Error("useCelebration must be used within a CelebrationProvider");
  }

  return context;
}
