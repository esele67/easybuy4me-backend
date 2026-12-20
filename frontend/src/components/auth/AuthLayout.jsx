// components/auth/AuthLayout.jsx
import { NavLink, useLocation } from "react-router-dom";
import useAuthTheme from "../../hooks/useAuthTheme";

// Adjust these to taste
const BLUR = 1.5; // higher = blurrier photo
const TINT = 0.3; // higher = darker photo (0 to 1)

// Outline of the photo area in bg.png (1672 x 941), so the cream panel stays sharp
const PHOTO_AREA =
  "M0 0 H962 L942 35 L928 85 L915 180 L894 370 L870 540 L847 710 L832 850 L819 941 H0 Z";

// The cream area on the right of bg.png (the opposite side of the same line).
// In dark mode it is painted over so the page is dark all the way across.
const CREAM_AREA =
  "M962 0 H1672 V941 H819 L832 850 L847 710 L870 540 L894 370 L915 180 L928 85 L942 35 Z";

function AuthBackground() {
  return (
    <svg
      viewBox="0 0 1672 941"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className="absolute inset-0 h-full w-full"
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

      {/* Dark mode: replace the cream side with the dark page colour */}
      <path
        d={CREAM_AREA}
        fill="#141011"
        stroke="#141011"
        strokeWidth="2"
        className="hidden dark:block"
      />
    </svg>
  );
}

const tabClass = ({ isActive }) =>
  `flex h-11 items-center justify-center rounded-xl text-sm font-bold transition ${
    isActive
      ? "bg-primary-dark text-white shadow-sm"
      : "text-primary-dark hover:bg-white/70 dark:text-text-muted dark:hover:bg-white/10"
  }`;

export default function AuthLayout({
  title,
  subtitle,
  showTabs = true,
  children,
}) {
  const location = useLocation();

  // Dark for members, group leaders and new visitors; light for admins.
  useAuthTheme();

  return (
    <div className="relative min-h-dvh bg-[#faefe6] dark:bg-page">
      {/* ---------- Mobile / tablet: slim brand header, no photo ---------- */}
      <header className="relative overflow-hidden bg-sidebar px-6 pb-14 pt-[max(env(safe-area-inset-top),1.75rem)] text-center text-white lg:hidden">
        {/* soft decorative glows instead of a photo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/[0.06]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-black/10"
        />

        <div className="relative flex flex-col items-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#fcf8f4] shadow-lg">
            <img
              src="/logo.png"
              alt=""
              className="h-11 w-auto object-contain mix-blend-multiply"
            />
          </span>

          <p className="mt-3 text-xl font-extrabold tracking-tight">
            EasyBuy4Me
          </p>
          <p className="mt-1 text-sm font-medium text-white/80">
            Buy Together. Save More.
          </p>
        </div>
      </header>

      {/* ---------- Desktop: photo background and headline ---------- */}
      <section className="fixed inset-0 hidden overflow-hidden bg-[#faefe6] dark:bg-page lg:block">
        <AuthBackground />

        <div className="absolute left-[6.5vw] top-[15vh] max-w-[40vw] text-white">
          <h2 className="text-[clamp(2.25rem,min(4vw,7.5vh),4.25rem)] font-extrabold leading-tight tracking-tight drop-shadow-lg">
            Buy Together.
            <br />
            Save More.
          </h2>

          <p className="mt-[2.5vh] max-w-lg text-[clamp(0.95rem,1.4vw,1.35rem)] text-white/90 drop-shadow-md">
            Great products, better prices. Join a buying group, shop with
            others and enjoy savings on the things you love.
          </p>
        </div>
      </section>

      {/* ---------- Form panel ---------- */}
      <main className="relative z-10 -mt-7 lg:ml-auto lg:mt-0 lg:flex lg:min-h-dvh lg:w-[45%] lg:items-center lg:justify-center lg:px-6 lg:py-5">
        <div className="mx-auto w-full max-w-[460px] animate-fade-up rounded-t-[2rem] border-white/70 bg-[#fcf8f4] px-5 pb-[max(env(safe-area-inset-bottom),2rem)] pt-6 shadow-[0_-10px_30px_rgba(43,7,8,0.18)] dark:border-white/10 dark:bg-surface sm:rounded-3xl sm:border sm:p-8 sm:shadow-xl lg:[@media(max-height:760px)]:py-5">
          {/* Logo row only on desktop; mobile has it in the header */}
          <div className="hidden items-center justify-center gap-3 lg:flex">
            <span className="flex items-center justify-center rounded-xl dark:bg-[#f7f2ec] dark:p-1.5">
              <img
                src="/logo.png"
                alt=""
                className="h-14 w-auto object-contain mix-blend-multiply [@media(max-height:760px)]:h-11"
              />
            </span>
            <span className="text-2xl font-extrabold tracking-tight text-sidebar dark:text-text">
              EasyBuy4Me
            </span>
          </div>

          {showTabs && (
            <nav className="grid grid-cols-2 rounded-xl bg-[#f3e8e1] dark:bg-fill lg:mt-5 lg:[@media(max-height:760px)]:mt-3">
              <NavLink to="/login" state={location.state} replace className={tabClass}>
                Login
              </NavLink>
              <NavLink to="/register" state={location.state} replace className={tabClass}>
                Sign Up
              </NavLink>
            </nav>
          )}

          <div className="my-5 lg:[@media(max-height:760px)]:my-3">
            <h1 className="text-2xl font-extrabold tracking-tight text-sidebar dark:text-text sm:text-3xl lg:[@media(max-height:760px)]:text-2xl">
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