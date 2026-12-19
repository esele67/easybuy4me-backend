// ---------------------------------------------------------------------------
// New-signup marker
// Set when someone registers so onboarding shows ONCE, right after signup.
// It is tied to the new account's id, expires after 30 minutes, and is cleared
// on every login, so existing users can never be sent to onboarding.
// ---------------------------------------------------------------------------
const NEW_SIGNUP_KEY = "easybuy4me_new_signup";
const NEW_SIGNUP_MAX_AGE = 30 * 60 * 1000; // 30 minutes
const BROWSE_INTRO_PREFIX = "easybuy4me_browse_intro_seen_";
const WELCOMED_PREFIX = "easybuy4me_welcomed_";

// Call with no argument right before register (id not known yet), then again
// with the newly created user once register succeeds.
export const markNewSignup = (user) => {
  try {
    localStorage.setItem(
      NEW_SIGNUP_KEY,
      JSON.stringify({ t: Date.now(), id: user?.id ?? null })
    );
  } catch {
    /* storage unavailable, onboarding is simply skipped */
  }
};

export const clearNewSignup = () => {
  try {
    localStorage.removeItem(NEW_SIGNUP_KEY);
  } catch {
    /* ignore */
  }
};

export const isNewSignup = (user) => {
  try {
    const raw = localStorage.getItem(NEW_SIGNUP_KEY);
    if (!raw) return false;

    let data = null;
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }

    // Old-style or broken markers are stale: discard them.
    if (!data || typeof data !== "object" || typeof data.t !== "number") {
      localStorage.removeItem(NEW_SIGNUP_KEY);
      return false;
    }

    // Expired.
    if (Date.now() - data.t > NEW_SIGNUP_MAX_AGE) {
      localStorage.removeItem(NEW_SIGNUP_KEY);
      return false;
    }

    // Belongs to a different account.
    if (
      data.id != null &&
      user?.id != null &&
      String(data.id) !== String(user.id)
    ) {
      localStorage.removeItem(NEW_SIGNUP_KEY);
      return false;
    }

    return true;
  } catch {
    return false;
  }
};

// Where a user lands after onboarding or login.
export const getLandingPath = (user) => {
  const role = String(user?.role || "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  if (role === "member") return "/dashboard";

  return "/dashboard";
};

// ---------------------------------------------------------------------------
// Browse Products welcome card: shown only until the user starts browsing.
// ---------------------------------------------------------------------------
const browseIntroKey = (user) => `${BROWSE_INTRO_PREFIX}${user?.id ?? "user"}`;

export const hasSeenBrowseIntro = (user) => {
  try {
    return localStorage.getItem(browseIntroKey(user)) === "1";
  } catch {
    return false;
  }
};

export const markBrowseIntroSeen = (user) => {
  try {
    localStorage.setItem(browseIntroKey(user), "1");
  } catch {
    /* ignore */
  }
};

// ---------------------------------------------------------------------------
// "Welcome" the first time, "Good to have you back" after that.
// Keyed by the real user id only. With no id yet there is no key, so nothing
// is read or saved until the authenticated user has loaded.
// ---------------------------------------------------------------------------
const welcomedKey = (user) =>
  user?.id != null ? `${WELCOMED_PREFIX}${user.id}` : null;

export const hasBeenWelcomed = (user) => {
  const key = welcomedKey(user);
  if (!key) return false;

  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
};

export const markWelcomed = (user) => {
  const key = welcomedKey(user);
  if (!key) return;

  try {
    localStorage.setItem(key, "1");
  } catch {
    /* ignore */
  }
};