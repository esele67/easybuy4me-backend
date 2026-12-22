// ---------------------------------------------------------------------------
// New-signup marker
// Set when someone registers so onboarding shows ONCE, right after signup.
// It is tied to the new account's id, expires after 30 minutes, and is cleared
// on every login, so existing users can never be sent to onboarding.
//
// Group leaders are the exception: their accounts are usually created or
// promoted by an admin, so they never "sign up". A leader sees the
// introduction once, on their first login on a device, and it is remembered
// for good once they finish or skip it.
// ---------------------------------------------------------------------------
const NEW_SIGNUP_KEY = "easybuy4me_new_signup";
const NEW_SIGNUP_MAX_AGE = 30 * 60 * 1000; // 30 minutes
const BROWSE_INTRO_PREFIX = "easybuy4me_browse_intro_seen_";
const WELCOMED_PREFIX = "easybuy4me_welcomed_";
const ONBOARDED_PREFIX = "easybuy4me_onboarded_";

// The leader whose introduction is on screen right now. It is saved as
// "done" only when onboarding itself finishes, so closing the tab half way
// through shows it again next time.
let pendingLeaderId = null;

const roleOf = (user) =>
  String(user?.role || "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

const needsLeaderIntro = (user) => {
  if (roleOf(user) !== "group_leader" || user?.id == null) return false;

  try {
    if (localStorage.getItem(`${ONBOARDED_PREFIX}${user.id}`) === "1") {
      return false;
    }

    pendingLeaderId = user.id;
    return true;
  } catch {
    return false;
  }
};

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

    // Login and sign-in screens also call this. Only the onboarding screen
    // finishing counts as "the leader has seen the introduction".
    const onOnboardingScreen = window.location.pathname.startsWith("/onboarding");

    if (pendingLeaderId != null && onOnboardingScreen) {
      localStorage.setItem(`${ONBOARDED_PREFIX}${pendingLeaderId}`, "1");
      pendingLeaderId = null;
    }
  } catch {
    /* ignore */
  }
};

const hasFreshSignupMarker = (user) => {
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

export const isNewSignup = (user) =>
  hasFreshSignupMarker(user) || needsLeaderIntro(user);

// Where a user lands after onboarding or login.
export const getLandingPath = () => "/dashboard";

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