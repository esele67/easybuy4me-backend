import { FcGoogle } from "react-icons/fc";

export default function SocialButtons({ onUnavailable }) {
  const handleGoogle = () => {
    onUnavailable?.("Google sign-in is not available yet.");
  };

  return (
    <div className="mt-4 [@media(max-height:760px)]:mt-3">
      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-[#e8dcd3]" />
        <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">
          Or continue with
        </span>
        <span className="h-px flex-1 bg-[#e8dcd3]" />
      </div>

      <button
        type="button"
        onClick={handleGoogle}
        className="mt-3 flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-[#e8dcd3] bg-white text-sm font-bold text-primary-dark transition hover:bg-[#f3e8e1] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-dark/40"
      >
        <FcGoogle className="h-5 w-5" aria-hidden="true" />
        Continue with Google
      </button>
    </div>
  );
}