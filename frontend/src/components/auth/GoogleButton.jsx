const GOOGLE_AUTH_URL = import.meta.env.VITE_GOOGLE_AUTH_URL;

export default function GoogleButton({ onUnavailable }) {
  const handleClick = () => {
    if (!GOOGLE_AUTH_URL) {
      onUnavailable?.("Google sign-in is not available yet.");
      return;
    }
    window.location.assign(GOOGLE_AUTH_URL);
  };

  return (
    <>
      <div className="my-5 flex items-center gap-3 text-xs text-text-muted">
        <span className="h-px flex-1 bg-gray-200" />
        or
        <span className="h-px flex-1 bg-gray-200" />
      </div>

      <button
        type="button"
        onClick={handleClick}
        className="flex h-13 w-full items-center justify-center gap-3 rounded-xl border border-gray-300 bg-white text-sm font-bold text-gray-900 transition hover:bg-gray-50"
      >
        <img
          src="/google.svg"
          alt=""
          className="h-5 w-5"
          onError={(e) => (e.currentTarget.style.display = "none")}
        />
        Continue with Google
      </button>
    </>
  );
}