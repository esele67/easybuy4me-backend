// utils/welcomeSession.js  (NEW FILE)
// The "Good to have you back" welcome shows once per login, right after
// signing in. Refreshing the page, or moving between tabs, shows the normal
// dashboard.
//
// It remembers a "login stamp" in sessionStorage. If your API sends
// last_login_at on the user, a new login changes the stamp and the welcome
// shows again. If it doesn't, the welcome shows once each time the browser
// tab is opened; call resetWelcomeSession() after a successful login to make
// it show on every login.
const PREFIX = "easybuy4me_welcome_session_";

const keyFor = (user) => (user?.id != null ? `${PREFIX}${user.id}` : null);

const stampOf = (user) =>
  String(user?.last_login_at ?? user?.lastLoginAt ?? user?.last_login ?? "");

export const shouldShowWelcome = (user) => {
  const key = keyFor(user);
  if (!key) return false;

  try {
    const stored = sessionStorage.getItem(key);
    return stored === null || stored !== stampOf(user);
  } catch {
    return false;
  }
};

export const markWelcomeShown = (user) => {
  const key = keyFor(user);
  if (!key) return;

  try {
    sessionStorage.setItem(key, stampOf(user));
  } catch {
    /* ignore */
  }
};

// Call this right after a successful login (optional, see above).
export const resetWelcomeSession = () => {
  try {
    Object.keys(sessionStorage)
      .filter((key) => key.startsWith(PREFIX))
      .forEach((key) => sessionStorage.removeItem(key));
  } catch {
    /* ignore */
  }
};