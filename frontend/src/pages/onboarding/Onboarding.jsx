import { useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ArrowRight, ChevronLeft } from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import {
  clearNewSignup,
  isNewSignup,
  getLandingPath,
} from "../../utils/onboarding";

const MAROON = "var(--color-primary-dark, #6b0f12)";
const BLUSH = "var(--color-blush, #f6dcdc)";
const CREAM = "var(--color-cream, #fbf5ee)";
const GOLD = "#f5b335";

const STYLES = `
  @keyframes ob-rise {
    from { opacity: 0; transform: translateY(14px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes ob-float {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-7px); }
  }
  @keyframes ob-swing {
    0%, 100% { transform: rotate(-7deg); }
    50% { transform: rotate(7deg); }
  }
  @keyframes ob-pop {
    0% { transform: scale(0); opacity: 0; }
    65% { transform: scale(1.18); opacity: 1; }
    100% { transform: scale(1); opacity: 1; }
  }
  @keyframes ob-twinkle {
    0%, 100% { opacity: 0.2; transform: scale(0.6); }
    50% { opacity: 1; transform: scale(1); }
  }
  @keyframes ob-spin { to { transform: rotate(360deg); } }
  @keyframes ob-fill {
    from { transform: scaleX(0); }
    to { transform: scaleX(1); }
  }
  @keyframes ob-draw {
    from { stroke-dashoffset: 40; }
    to { stroke-dashoffset: 0; }
  }
  @keyframes ob-pulse {
    0% { transform: scale(0.8); opacity: 0.7; }
    100% { transform: scale(1.9); opacity: 0; }
  }

  .ob-text { animation: ob-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both; }
  .ob-art * { transform-box: fill-box; }

  /* Animations only run on the slide that is on screen. */
  .ob-on .ob-float { animation: ob-float 3s ease-in-out infinite; animation-delay: var(--d, 0s); }
  .ob-on .ob-swing { animation: ob-swing 2.6s ease-in-out infinite; transform-origin: 50% 0%; }
  .ob-on .ob-pop {
    animation: ob-pop 0.6s cubic-bezier(0.22, 1, 0.36, 1) both;
    animation-delay: var(--d, 0s);
    transform-origin: 50% 50%;
  }
  .ob-on .ob-spark { animation: ob-twinkle 2.2s ease-in-out infinite; animation-delay: var(--d, 0s); transform-origin: 50% 50%; }
  .ob-on .ob-spin { animation: ob-spin 26s linear infinite; transform-origin: 50% 50%; }
  .ob-on .ob-fill {
    animation: ob-fill 1.6s ease-out both;
    animation-delay: var(--d, 0s);
    transform-origin: 0% 50%;
  }
  .ob-on .ob-draw {
    stroke-dasharray: 40;
    animation: ob-draw 0.6s ease-out both;
    animation-delay: var(--d, 0s);
  }
  .ob-on .ob-ring { animation: ob-pulse 2s ease-out infinite; animation-delay: var(--d, 0s); transform-origin: 50% 50%; }

  @media (prefers-reduced-motion: reduce) {
    .ob-text,
    .ob-on .ob-float, .ob-on .ob-swing, .ob-on .ob-pop, .ob-on .ob-spark,
    .ob-on .ob-spin, .ob-on .ob-fill, .ob-on .ob-draw, .ob-on .ob-ring { animation: none; }
  }
`;

/* ------------------------------ Illustrations ------------------------------ */

function Sparkle({ x, y, delay = "0s", size = 6, color = MAROON }) {
  const s = size;
  return (
    <path
      className="ob-spark"
      style={{ "--d": delay }}
      d={`M${x} ${y - s} L${x + s * 0.3} ${y - s * 0.3} L${x + s} ${y} L${x + s * 0.3} ${y + s * 0.3} L${x} ${y + s} L${x - s * 0.3} ${y + s * 0.3} L${x - s} ${y} L${x - s * 0.3} ${y - s * 0.3} Z`}
      fill={color}
    />
  );
}

function SceneFrame({ label, children }) {
  return (
    <svg
      viewBox="0 0 280 250"
      role="img"
      aria-label={label}
      className="ob-art h-auto max-h-full w-full max-w-[21rem]"
    >
      <g className="ob-spin">
        <circle
          cx="140"
          cy="125"
          r="122"
          fill="none"
          stroke={CREAM}
          strokeWidth="2"
          strokeDasharray="3 10"
          strokeLinecap="round"
          opacity="0.45"
        />
      </g>
      <circle cx="140" cy="125" r="112" fill={CREAM} />
      <circle cx="140" cy="125" r="96" fill={BLUSH} opacity="0.5" />
      {children}
    </svg>
  );
}

function Buyer({ x, y, delay }) {
  return (
    <g className="ob-float" style={{ "--d": delay }}>
      <circle cx={x} cy={y} r="12" fill={BLUSH} stroke={MAROON} strokeWidth="2.5" />
      <circle cx={x} cy={y - 3} r="4.5" fill={MAROON} />
      <path d={`M${x - 17} ${y + 40} q0 -26 17 -26 q17 0 17 26 z`} fill={MAROON} />
      <rect x={x - 12} y={y + 30} width="24" height="20" rx="3" fill={CREAM} stroke={MAROON} strokeWidth="2" />
      <path d={`M${x - 12} ${y + 37} h24 M${x} ${y + 30} v7`} stroke={MAROON} strokeWidth="2" />
    </g>
  );
}

// Screen 1: everyone gets their own product at a better price.
function BuyTogetherScene() {
  return (
    <SceneFrame label="Three buyers each holding their own product under a lower group price tag">
      <ellipse cx="140" cy="206" rx="92" ry="7" fill={MAROON} opacity="0.12" />

      <g className="ob-swing">
        <path d="M140 14 V38" stroke={MAROON} strokeWidth="2.5" strokeLinecap="round" />
        <rect x="96" y="38" width="88" height="60" rx="12" fill={MAROON} />
        <circle cx="140" cy="46" r="2.8" fill={CREAM} />
        <text x="140" y="64" textAnchor="middle" fontSize="11" fontWeight="700" fill={BLUSH} fontFamily="inherit">
          ₦50,000
        </text>
        <path
          className="ob-draw"
          pathLength="40"
          style={{ "--d": "0.6s" }}
          d="M114 60 L166 60"
          stroke={GOLD}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <text x="140" y="87" textAnchor="middle" fontSize="17" fontWeight="800" fill={CREAM} fontFamily="inherit">
          ₦35,000
        </text>
      </g>

      <g className="ob-pop" style={{ "--d": "1.1s" }}>
        <circle cx="192" cy="42" r="16" fill={GOLD} stroke={MAROON} strokeWidth="2.5" />
        <text x="192" y="46" textAnchor="middle" fontSize="10" fontWeight="800" fill={MAROON} fontFamily="inherit">
          -30%
        </text>
      </g>

      <Buyer x={76} y={140} delay="0s" />
      <Buyer x={140} y={146} delay="0.4s" />
      <Buyer x={204} y={140} delay="0.8s" />

      <Sparkle x={44} y={78} delay="0s" size={7} color={GOLD} />
      <Sparkle x={236} y={104} delay="0.7s" size={6} />
      <Sparkle x={52} y={176} delay="1.3s" size={5} />
    </SceneFrame>
  );
}

function Avatar({ x, y, delay, you = false }) {
  return (
    <g className="ob-pop" style={{ "--d": delay }}>
      <circle
        cx={x}
        cy={y}
        r="15"
        fill={you ? GOLD : BLUSH}
        stroke={MAROON}
        strokeWidth="2.5"
      />
      {you ? (
        <path d={`M${x - 6} ${y} h12 M${x} ${y - 6} v12`} stroke={MAROON} strokeWidth="3" strokeLinecap="round" />
      ) : (
        <>
          <circle cx={x} cy={y - 3} r="5" fill={MAROON} />
          <path d={`M${x - 9} ${y + 11} q9 -10 18 0`} fill={MAROON} />
        </>
      )}
    </g>
  );
}

// Screen 2: more buyers join, the price drops for everyone.
function FindGroupScene() {
  const xs = [56, 98, 140, 182, 224];

  return (
    <SceneFrame label="Buyers joining a group while the shared price drops">
      {xs.map((x) => (
        <circle
          key={x}
          cx={x}
          cy="62"
          r="15"
          fill="none"
          stroke={MAROON}
          strokeWidth="2"
          strokeDasharray="3 5"
          opacity="0.35"
        />
      ))}

      <Avatar x={56} y={62} delay="0.2s" />
      <Avatar x={98} y={62} delay="0.6s" />
      <Avatar x={140} y={62} delay="1s" />
      <Avatar x={182} y={62} delay="1.4s" />
      <Avatar x={224} y={62} delay="1.8s" you />

      <g className="ob-pop" style={{ "--d": "2s" }}>
        <text x="224" y="92" textAnchor="middle" fontSize="9" fontWeight="800" fill={MAROON} fontFamily="inherit">
          You
        </text>
      </g>

      <rect x="48" y="108" width="184" height="14" rx="7" fill={BLUSH} stroke={MAROON} strokeWidth="2" />
      <rect
        className="ob-fill"
        style={{ "--d": "0.3s", animationDuration: "2.2s" }}
        x="48"
        y="108"
        width="184"
        height="14"
        rx="7"
        fill={MAROON}
      />

      <g className="ob-pop" style={{ "--d": "2.4s" }}>
        <circle cx="232" cy="115" r="16" fill={GOLD} stroke={MAROON} strokeWidth="2.5" />
        <text x="232" y="119" textAnchor="middle" fontSize="10" fontWeight="800" fill={MAROON} fontFamily="inherit">
          -30%
        </text>
      </g>

      <g className="ob-pop" style={{ "--d": "2.2s" }}>
        <rect x="42" y="148" width="86" height="42" rx="12" fill={BLUSH} stroke={MAROON} strokeWidth="2" />
        <text x="85" y="162" textAnchor="middle" fontSize="9" fontWeight="700" fill={MAROON} opacity="0.7" fontFamily="inherit">
          Alone
        </text>
        <text x="85" y="179" textAnchor="middle" fontSize="13" fontWeight="800" fill={MAROON} fontFamily="inherit">
          ₦50,000
        </text>
        <path d="M58 175 L112 175" stroke={MAROON} strokeWidth="2" strokeLinecap="round" opacity="0.6" />
      </g>

      <path d="M131 169 h14 m-6 -6 l6 6 l-6 6" fill="none" stroke={MAROON} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

      <g className="ob-pop" style={{ "--d": "2.6s" }}>
        <rect x="152" y="148" width="86" height="42" rx="12" fill={MAROON} />
        <text x="195" y="162" textAnchor="middle" fontSize="9" fontWeight="700" fill={CREAM} opacity="0.8" fontFamily="inherit">
          Together
        </text>
        <text x="195" y="180" textAnchor="middle" fontSize="14" fontWeight="800" fill={GOLD} fontFamily="inherit">
          ₦35,000
        </text>
      </g>

      <Sparkle x={36} y={118} delay="0s" size={6} color={GOLD} />
      <Sparkle x={246} y={176} delay="0.9s" size={5} />
      <Sparkle x={140} y={214} delay="1.4s" size={5} color={GOLD} />
    </SceneFrame>
  );
}

function Step({ y, done, delay }) {
  return (
    <g>
      {done ? (
        <>
          <g className="ob-pop" style={{ "--d": delay }}>
            <circle cx="116" cy={y} r="8" fill={MAROON} />
          </g>
          <path
            className="ob-draw"
            pathLength="40"
            style={{ "--d": delay }}
            d={`M111.5 ${y} l3.5 3.5 l6 -7`}
            fill="none"
            stroke={CREAM}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <circle className="ob-ring" style={{ "--d": delay }} cx="116" cy={y} r="8" fill="none" stroke={MAROON} strokeWidth="2" />
          <circle cx="116" cy={y} r="8" fill={GOLD} stroke={MAROON} strokeWidth="2.2" />
          <circle cx="116" cy={y} r="2.6" fill={MAROON} />
        </>
      )}
      <rect x="132" y={y - 6} width="38" height="5" rx="2.5" fill={MAROON} opacity={done ? 0.85 : 0.5} />
      <rect x="132" y={y + 2} width="26" height="4" rx="2" fill={BLUSH} />
    </g>
  );
}

// Screen 3: pay, track progress, follow the order to delivery.
function TrackScene() {
  return (
    <SceneFrame label="A phone showing payment progress and delivery tracking">
      <g className="ob-float" style={{ "--d": "0s" }}>
        <rect x="96" y="22" width="88" height="176" rx="16" fill={MAROON} />
        <rect x="102" y="30" width="76" height="160" rx="11" fill={CREAM} />
        <rect x="128" y="33" width="24" height="4" rx="2" fill={MAROON} opacity="0.3" />

        <rect x="108" y="46" width="18" height="18" rx="5" fill={BLUSH} stroke={MAROON} strokeWidth="1.8" />
        <path d="M108 54 h18 M117 46 v8" stroke={MAROON} strokeWidth="1.5" />
        <rect x="132" y="48" width="38" height="5" rx="2.5" fill={MAROON} />
        <rect x="132" y="58" width="26" height="4" rx="2" fill={BLUSH} />

        <text x="108" y="84" fontSize="8" fontWeight="800" fill={MAROON} fontFamily="inherit">
          Group progress
        </text>
        <text x="172" y="84" textAnchor="end" fontSize="8" fontWeight="800" fill={MAROON} fontFamily="inherit">
          80%
        </text>
        <rect x="108" y="90" width="64" height="8" rx="4" fill={BLUSH} />
        <rect
          className="ob-fill"
          style={{ "--d": "0.5s" }}
          x="108"
          y="90"
          width="52"
          height="8"
          rx="4"
          fill={MAROON}
        />

        <path d="M116 126 V166" stroke={BLUSH} strokeWidth="3" strokeLinecap="round" />
        <Step y={122} done delay="1.2s" />
        <Step y={146} done delay="1.7s" />
        <Step y={170} done={false} delay="2.2s" />
      </g>

      <g className="ob-float" style={{ "--d": "0.3s" }}>
        <circle cx="62" cy="92" r="18" fill={GOLD} stroke={MAROON} strokeWidth="2.5" />
        <text x="62" y="98" textAnchor="middle" fontSize="17" fontWeight="800" fill={MAROON} fontFamily="inherit">
          ₦
        </text>
      </g>

      <g className="ob-float" style={{ "--d": "0.8s" }}>
        <rect x="200" y="136" width="36" height="32" rx="5" fill={CREAM} stroke={MAROON} strokeWidth="2.5" />
        <path d="M200 147 h36 M218 136 v11" stroke={MAROON} strokeWidth="2.5" />
        <circle cx="236" cy="136" r="11" fill={GOLD} stroke={MAROON} strokeWidth="2.5" />
        <path d="M231 136 l3.5 3.5 l6 -7" fill="none" stroke={MAROON} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      <Sparkle x={52} y={158} delay="0s" size={6} />
      <Sparkle x={228} y={84} delay="0.8s" size={6} color={GOLD} />
      <Sparkle x={206} y={196} delay="1.4s" size={5} />
    </SceneFrame>
  );
}

/* --------------------------------- Content --------------------------------- */

const SLIDES = [
  {
    scene: BuyTogetherScene,
    eyebrow: "Buy together, pay less",
    title: "Why Pay More When You Can Buy Together?",
    text: "Join other buyers and unlock a better price. Everyone gets their own product.",
  },
  {
    scene: FindGroupScene,
    eyebrow: "Find your group",
    title: "More Buyers. Better Deals.",
    text: "Join a group or start one. The more people buy, the less everyone pays.",
  },
  {
    scene: TrackScene,
    eyebrow: "Secure your spot",
    title: "Your Deal, Your Product, Your Way.",
    text: "Pay, track your group's progress, and follow your order to delivery.",
  },
];

export default function Onboarding() {
  const { user, updateMyPhone } = useAuth();
  const navigate = useNavigate();
  const touchStart = useRef(null);

  const isFreshSignup = isNewSignup(user);

  const hasPhone = Boolean(String(user?.phone || "").trim());

  // New signups can see the introduction.
  // Existing users can access onboarding only when their phone is missing.
  const allowed = isFreshSignup || !hasPhone;

  const [index, setIndex] = useState(0);

  // Existing users without a phone go directly to phone completion.
  const [showPhoneStep, setShowPhoneStep] = useState(
    () => !isFreshSignup && !hasPhone
  );

  const [phone, setPhone] = useState(user?.phone || "");
  const [savingPhone, setSavingPhone] = useState(false);
  const [phoneError, setPhoneError] = useState("");

  if (!allowed) {
    return <Navigate to={getLandingPath(user)} replace />;
  }

  const isLast = index === SLIDES.length - 1;
  const slide = SLIDES[index];

  // Always finish on the user's own landing page.
  const finish = () => {
    clearNewSignup();
    navigate(getLandingPath(user), { replace: true });
  };

  const goToPhoneStep = () => {
    if (user?.phone) {
      finish();
      return;
    }

    setShowPhoneStep(true);
  };

  const next = () => {
    if (isLast) {
      goToPhoneStep();
    } else {
      setIndex((value) => value + 1);
    }
  };

  const prev = () => setIndex((value) => Math.max(0, value - 1));

  const handlePhoneSubmit = async (event) => {
    event.preventDefault();
    setPhoneError("");

    if (!phone.trim()) {
      setPhoneError("Please enter your phone number.");
      return;
    }

    try {
      setSavingPhone(true);

      await updateMyPhone(phone.trim());

      finish();
    } catch (error) {
      setPhoneError(
        error.response?.data?.message ||
          error.response?.data?.error ||
          "Unable to save your phone number. Please try again."
      );
    } finally {
      setSavingPhone(false);
    }
  };

  const onTouchEnd = (event) => {
    if (touchStart.current == null) return;
    const delta = event.changedTouches[0].clientX - touchStart.current;
    touchStart.current = null;

    if (delta < -50) {
      if (!isLast) setIndex((value) => value + 1);
    } else if (delta > 50) {
      prev();
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-sidebar">
      <style>{STYLES}</style>

      {/* Top bar */}
      <div className="flex items-center justify-between px-5 pt-[max(env(safe-area-inset-top),1.25rem)] text-white">
        <span className="text-base font-extrabold tracking-tight">
          EasyBuy4Me
        </span>
        {!showPhoneStep && !isLast && (
          <button
            type="button"
            onClick={goToPhoneStep}
            className="flex h-10 items-center rounded-lg px-3 text-sm font-semibold text-white/80 hover:bg-white/10"
          >
            Skip
          </button>
        )}
      </div>

      {/* Illustrations */}
      {!showPhoneStep && (
        <div
          className="min-h-0 flex-1 overflow-hidden"
          onTouchStart={(event) => {
            touchStart.current = event.touches[0].clientX;
          }}
          onTouchEnd={onTouchEnd}
        >
          <div
            className="flex h-full transition-transform duration-500 ease-out"
            style={{ transform: `translateX(-${index * 100}%)` }}
          >
            {SLIDES.map(({ scene: Scene }, slideIndex) => (
              <div
                key={slideIndex}
                aria-hidden={slideIndex !== index}
                className={`flex h-full w-full shrink-0 items-center justify-center px-5 py-3 ${
                  slideIndex === index ? "ob-on" : ""
                }`}
              >
                <Scene />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Keeps the bottom sheet pinned to the bottom when illustrations are hidden */}
      {showPhoneStep && <div className="flex-1" />}

      {/* Bottom sheet */}
      <div className="rounded-t-[2rem] bg-[#fcf8f4] px-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-6 shadow-[0_-10px_30px_rgba(0,0,0,0.2)]">
        <div className="mx-auto w-full max-w-md">
          {!showPhoneStep ? (
            <>
              <div className="min-h-[9.75rem]" aria-live="polite">
                <div key={index} className="ob-text">
                  <span className="inline-flex rounded-full bg-blush px-3 py-1 text-xs font-bold text-primary-dark">
                    {slide.eyebrow}
                  </span>

                  <h1 className="mt-3 text-2xl font-extrabold leading-tight tracking-tight text-sidebar">
                    {slide.title}
                  </h1>

                  <p className="mt-2 text-base leading-relaxed text-text-muted">
                    {slide.text}
                  </p>
                </div>
              </div>

              <div className="mt-2 flex items-center justify-between">
                <div className="flex items-center gap-1">
                  {SLIDES.map((_, dot) => (
                    <button
                      key={dot}
                      type="button"
                      onClick={() => setIndex(dot)}
                      aria-label={`Go to screen ${dot + 1}`}
                      aria-current={dot === index}
                      className="flex h-6 items-center px-0.5"
                    >
                      <span
                        className={`h-2 rounded-full transition-all duration-300 ${
                          dot === index
                            ? "w-7 bg-primary-dark"
                            : "w-2 bg-[#e0d1c7]"
                        }`}
                      />
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {index > 0 && (
                    <button
                      type="button"
                      onClick={prev}
                      aria-label="Previous screen"
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e0d1c7] bg-white text-primary-dark transition hover:bg-blush active:scale-95"
                    >
                      <ChevronLeft size={18} />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={next}
                    className="flex h-12 items-center gap-2 rounded-xl bg-primary-dark px-6 text-base font-bold text-white shadow-md transition hover:bg-sidebar active:scale-[0.98]"
                  >
                    {isLast ? "Get started" : "Next"}
                    <ArrowRight size={18} />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="py-3">
              <span className="inline-flex rounded-full bg-blush px-3 py-1 text-xs font-bold text-primary-dark">
                One last step
              </span>

              <h1 className="mt-3 text-2xl font-extrabold leading-tight tracking-tight text-sidebar">
                Complete Your Profile
              </h1>

              <p className="mt-2 text-sm leading-relaxed text-text-muted">
                Add your phone number so we can reach you about your purchases,
                orders and account updates.
              </p>

              <div className="mt-5 space-y-3">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-sidebar">
                    Full name
                  </label>
                  <input
                    type="text"
                    value={user?.full_name || ""}
                    readOnly
                    className="w-full rounded-xl border border-[#e0d1c7] bg-[#f5eee8] px-4 py-3 text-sm text-gray-600 outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-sidebar">
                    Email address
                  </label>
                  <input
                    type="email"
                    value={user?.email || ""}
                    readOnly
                    className="w-full rounded-xl border border-[#e0d1c7] bg-[#f5eee8] px-4 py-3 text-sm text-gray-600 outline-none"
                  />
                </div>

                <form onSubmit={handlePhoneSubmit}>
                  <label
                    htmlFor="onboarding-phone"
                    className="mb-1 block text-sm font-semibold text-sidebar"
                  >
                    Phone number
                  </label>

                  <input
                    id="onboarding-phone"
                    type="tel"
                    value={phone}
                    onChange={(event) => {
                      setPhone(event.target.value);
                      setPhoneError("");
                    }}
                    placeholder="08012345678"
                    autoComplete="tel"
                    required
                    disabled={savingPhone}
                    className="w-full rounded-xl border border-[#d8c5b9] bg-white px-4 py-3 text-sm text-sidebar outline-none transition focus:border-primary-dark focus:ring-2 focus:ring-primary-dark/10 disabled:opacity-60"
                  />

                  <p className="mt-1 text-xs text-text-muted">
                    Use your Nigerian mobile number, e.g. 08012345678.
                  </p>

                  {phoneError && (
                    <p
                      className="mt-2 text-sm font-medium text-red-600"
                      role="alert"
                    >
                      {phoneError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={savingPhone}
                    className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary-dark px-6 text-base font-bold text-white shadow-md transition hover:bg-sidebar disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {savingPhone ? "Saving..." : "Save and continue"}
                    {!savingPhone && <ArrowRight size={18} />}
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}