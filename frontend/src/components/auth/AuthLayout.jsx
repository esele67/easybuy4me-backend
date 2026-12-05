import { NavLink, useLocation } from "react-router-dom";

// Adjust these to taste
const BLUR = 1.5; // higher = blurrier photo
const TINT = 0.3; // higher = darker photo (0 to 1)

// Outline of the photo area in bg.png (1672 x 941), so the cream panel stays sharp
const PHOTO_AREA =
  "M0 0 H962 L942 35 L928 85 L915 180 L894 370 L870 540 L847 710 L832 850 L819 941 H0 Z";

function AuthBackground() {
  return (
    <svg
      viewBox="0 0 1672 941"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className="absolute bottom-0 left-0 h-auto w-[185%] lg:inset-0 lg:h-full lg:w-full"
    >
      <defs>
        <clipPath id="auth-photo">
          <path d={PHOTO_AREA} />
        </clipPath>

        <filter id="auth-blur" x="-5%" y="-5%" width="110%" height="110%">
          <feGaussianBlur stdDeviation={BLUR} edgeMode="duplicate" />
        </filter>

        <linearGradient id="auth-shade" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2b0708" stopOpacity="0.55" />
          <stop offset="0.6" stopColor="#2b0708" stopOpacity="0.12" />
          <stop offset="1" stopColor="#2b0708" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Sharp original, including the cream panel */}
      <image href="/bg.png" width="1672" height="941" />

      {/* Soft, tinted copy of the photo side only */}
      <g clipPath="url(#auth-photo)">
        <image
          href="/bg.png"
          width="1672"
          height="941"
          filter="url(#auth-blur)"
        />
        <rect width="1672" height="941" fill="#5a1214" opacity={TINT} />
        <rect width="1000" height="941" fill="url(#auth-shade)" />
      </g>
    </svg>
  );
}

const tabClass = ({ isActive }) =>
  `flex h-11 items-center justify-center rounded-xl text-sm font-bold transition ${
    isActive
      ? "bg-primary-dark text-white shadow-sm"
      : "text-primary-dark hover:bg-white/70"
  }`;

export default function AuthLayout({
  title,
  subtitle,
  showTabs = true,
  children,
}) {
  const location = useLocation();

  return (
    <div className="relative min-h-dvh bg-[#faefe6]">
      {/* Background and headline */}
      <section className="relative h-80 overflow-hidden bg-sidebar sm:h-[26rem] lg:fixed lg:inset-0 lg:h-auto lg:bg-[#faefe6]">
        <AuthBackground />

        {/* Extra contrast behind the headline on small screens */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/10 to-transparent lg:hidden"
        />

        <div className="absolute left-5 right-5 top-7 text-white lg:left-[6.5vw] lg:right-auto lg:top-[15vh] lg:max-w-[40vw]">
          <h2 className="text-3xl font-extrabold leading-tight tracking-tight drop-shadow-lg sm:text-4xl lg:text-[clamp(2.25rem,min(4vw,7.5vh),4.25rem)]">
            Buy Together.
            <br />
            Save More.
          </h2>

          <p className="mt-3 max-w-xs text-sm text-white/90 drop-shadow-md sm:max-w-md sm:text-base lg:mt-[2.5vh] lg:max-w-lg lg:text-[clamp(0.95rem,1.4vw,1.35rem)]">
            Great products, better prices. Join a buying group, shop with
            others and enjoy savings on the things you love.
          </p>
        </div>
      </section>

      {/* Form panel */}
      <main className="relative z-10 -mt-6 px-4 pb-8 lg:ml-auto lg:mt-0 lg:flex lg:min-h-dvh lg:w-[45%] lg:items-center lg:justify-center lg:px-6 lg:py-5">
        <div className="mx-auto w-full max-w-[460px] animate-fade-up rounded-3xl border border-white/70 bg-[#fcf8f4] p-5 shadow-xl sm:p-8 lg:[@media(max-height:760px)]:py-5">
          <div className="flex items-center justify-center gap-3">
            <img
              src="/logo.png"
              alt=""
              className="h-14 w-auto object-contain mix-blend-multiply [@media(max-height:760px)]:h-11"
            />
            <span className="text-2xl font-extrabold tracking-tight text-sidebar">
              EasyBuy4Me
            </span>
          </div>

          {showTabs && (
            <nav className="mt-5 grid grid-cols-2 rounded-xl bg-[#f3e8e1] [@media(max-height:760px)]:mt-3">
              <NavLink to="/login" state={location.state} replace className={tabClass}>
                Login
              </NavLink>
              <NavLink to="/register" state={location.state} replace className={tabClass}>
                Sign Up
              </NavLink>
            </nav>
          )}

          <div className="my-5 [@media(max-height:760px)]:my-3">
            <h1 className="text-2xl font-extrabold tracking-tight text-sidebar sm:text-3xl [@media(max-height:760px)]:text-2xl">
              {title}
            </h1>
            <p className="mt-1 text-sm text-text-muted">{subtitle}</p>
          </div>

          {children}
        </div>
      </main>
    </div>
  );
}