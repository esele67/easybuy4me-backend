// Transactional email through Brevo's HTTP API (no SMTP, no extra dependency).
//
// Safety rules built into this module:
//  - Nothing is sent unless EMAIL_DELIVERY_ENABLED=true AND the API key, the
//    sender address and FRONTEND_URL are all set.
//  - Senders on free-mail domains (gmail.com ...) or on *.vercel.app /
//    *.onrender.com are refused, because those domains can never be
//    authenticated in Brevo.
//  - sendMail() only resolves when Brevo accepted the message. Any other
//    outcome throws, so callers can never report a false "email sent".
//  - Tokens, links, message bodies and the API key are never logged here.

const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";
const REQUEST_TIMEOUT_MS = 10000;

const BLOCKED_SENDER_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "ymail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
]);

const BLOCKED_SENDER_SUFFIXES = ["vercel.app", "onrender.com", "netlify.app"];

export class MailNotConfiguredError extends Error {
  constructor() {
    super("Email delivery is not configured");
    this.name = "MailNotConfiguredError";
  }
}

export class MailDeliveryError extends Error {
  constructor(message, { status = null, code = null } = {}) {
    super(message);
    this.name = "MailDeliveryError";
    this.status = status;
    this.code = code;
  }
}

function isBlockedSenderDomain(domain) {
  if (BLOCKED_SENDER_DOMAINS.has(domain)) return true;

  return BLOCKED_SENDER_SUFFIXES.some(
    (suffix) => domain === suffix || domain.endsWith(`.${suffix}`)
  );
}

// Read at call time so the values can be added later without code changes.
function readConfig() {
  const e = process.env;

  return {
    enabled: String(e.EMAIL_DELIVERY_ENABLED || "").trim().toLowerCase() === "true",
    apiKey: String(e.BREVO_API_KEY || "").trim(),
    fromEmail: String(e.MAIL_FROM_EMAIL || "").trim().toLowerCase(),
    fromName: String(e.MAIL_FROM_NAME || "").trim() || "EasyBuy4Me",
    frontendUrl: String(e.FRONTEND_URL || "").trim().replace(/\/+$/, ""),
  };
}

// Returns { configured, reason }. "reason" is a short code for diagnostics and
// never contains a secret.
export function getMailStatus() {
  const cfg = readConfig();

  if (!cfg.enabled) return { configured: false, reason: "delivery_disabled" };
  if (!cfg.apiKey) return { configured: false, reason: "missing_api_key" };

  const sender = /^[^\s@]+@([^\s@]+\.[^\s@]+)$/.exec(cfg.fromEmail);

  if (!sender) return { configured: false, reason: "invalid_sender" };

  if (isBlockedSenderDomain(sender[1])) {
    return { configured: false, reason: "unauthenticatable_sender_domain" };
  }

  let url;

  try {
    url = new URL(cfg.frontendUrl);
  } catch {
    return { configured: false, reason: "invalid_frontend_url" };
  }

  if (!["http:", "https:"].includes(url.protocol)) {
    return { configured: false, reason: "invalid_frontend_url" };
  }

  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
    return { configured: false, reason: "insecure_frontend_url" };
  }

  return { configured: true, reason: null };
}

export const isMailConfigured = () => getMailStatus().configured;

// The token travels in the URL fragment so it is never sent to a server or in
// a Referer header. The frontend removes it from the address bar after reading.
export function buildResetLink(token) {
  const { frontendUrl } = readConfig();

  if (!frontendUrl) throw new MailNotConfiguredError();

  return `${frontendUrl}/reset-password#token=${encodeURIComponent(token)}`;
}

export async function sendMail({ to, toName, subject, html, text }) {
  if (!getMailStatus().configured) throw new MailNotConfiguredError();

  const cfg = readConfig();

  let response;

  try {
    response = await fetch(BREVO_ENDPOINT, {
      method: "POST",
      headers: {
        "api-key": cfg.apiKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: cfg.fromName, email: cfg.fromEmail },
        to: [toName ? { email: to, name: toName } : { email: to }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    throw new MailDeliveryError("Email provider request failed", {
      code: err?.name === "TimeoutError" ? "timeout" : "network_error",
    });
  }

  if (!response.ok) {
    let code = null;

    try {
      const body = await response.json();
      if (typeof body?.code === "string") code = body.code.slice(0, 60);
    } catch {
      /* ignore unreadable error bodies */
    }

    throw new MailDeliveryError("Email provider rejected the request", {
      status: response.status,
      code,
    });
  }

  let messageId = null;

  try {
    const body = await response.json();
    messageId = body?.messageId ?? null;
  } catch {
    /* a missing body does not mean the send failed */
  }

  return { messageId };
}