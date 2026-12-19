// Plain, dependency-free email templates. Every dynamic value is HTML-escaped.

const BRAND = "EasyBuy4Me";

const COLORS = {
  primary: "#7a0c0f",
  page: "#faefe6",
  card: "#fcf8f4",
  text: "#2b1b1c",
  muted: "#6b5b5c",
};

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => {
    const map = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[char];
  });
}

function firstName(name) {
  return String(name || "").trim().split(/\s+/)[0] || "there";
}

function render({ heading, paragraphs = [], button, footnote }) {
  const body = paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${COLORS.text};">${escapeHtml(p)}</p>`
    )
    .join("");

  const action = button
    ? `<p style="margin:24px 0;"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:${COLORS.primary};color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 24px;border-radius:10px;">${escapeHtml(button.label)}</a></p><p style="margin:0 0 16px;font-size:12px;line-height:1.5;color:${COLORS.muted};word-break:break-all;">If the button doesn't work, copy this link into your browser:<br>${escapeHtml(button.url)}</p>`
    : "";

  const note = footnote
    ? `<p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:${COLORS.muted};">${escapeHtml(footnote)}</p>`
    : "";

  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:${COLORS.page};font-family:Arial,Helvetica,sans-serif;"><div style="max-width:520px;margin:0 auto;background:${COLORS.card};border-radius:16px;padding:32px;"><p style="margin:0 0 20px;font-size:20px;font-weight:800;color:${COLORS.primary};">${BRAND}</p><h1 style="margin:0 0 16px;font-size:22px;color:${COLORS.text};">${escapeHtml(heading)}</h1>${body}${action}${note}</div></body></html>`;

  const text = [
    heading,
    "",
    ...paragraphs,
    ...(button ? ["", `${button.label}: ${button.url}`] : []),
    ...(footnote ? ["", footnote] : []),
  ].join("\n");

  return { html, text };
}

export function passwordResetEmail({ name, link, minutes = 30 }) {
  return {
    subject: `Reset your ${BRAND} password`,
    ...render({
      heading: "Reset your password",
      paragraphs: [
        `Hi ${firstName(name)},`,
        `We received a request to reset the password for your ${BRAND} account. Use the button below to choose a new password.`,
        `This link expires in ${minutes} minutes and can only be used once.`,
      ],
      button: { label: "Choose a new password", url: link },
      footnote:
        "If you didn't ask for this, you can safely ignore this email. Your password will not change.",
    }),
  };
}

// reason: "forgot" (they used Forgot Password) or "set" (Account Security)
export function googlePasswordSetupEmail({ name, link, minutes = 30, reason }) {
  const fromForgot = reason === "forgot";

  return {
    subject: fromForgot
      ? `Your ${BRAND} account uses Google sign-in`
      : `Set a password for your ${BRAND} account`,
    ...render({
      heading: fromForgot
        ? "Your account uses Google sign-in"
        : "Set a password",
      paragraphs: fromForgot
        ? [
            `Hi ${firstName(name)},`,
            "Someone asked to reset the password for this account. This account signs in with Google, so it doesn't have a password to reset.",
            "You can keep signing in with Google. If you would also like to sign in with your email and a password, use the button below to set one.",
            `This link expires in ${minutes} minutes and can only be used once.`,
          ]
        : [
            `Hi ${firstName(name)},`,
            `You asked to add a password to your ${BRAND} account, which currently signs in with Google.`,
            "Use the button below to verify your email and choose a password. Google sign-in will keep working.",
            `This link expires in ${minutes} minutes and can only be used once.`,
          ],
      button: { label: "Set a password", url: link },
      footnote:
        "If you didn't request this, ignore this email. No password will be created.",
    }),
  };
}

// method: "reset" | "change" | "set"
export function passwordChangedEmail({ name, method }) {
  const added = method === "set";

  return {
    subject: added
      ? `A password was added to your ${BRAND} account`
      : `Your ${BRAND} password was changed`,
    ...render({
      heading: added ? "Password added" : "Password changed",
      paragraphs: [
        `Hi ${firstName(name)},`,
        added
          ? `A password was just added to your ${BRAND} account. You can now sign in with your email and password or with Google.`
          : `The password for your ${BRAND} account was just changed. Any other devices that were signed in have been signed out.`,
        `If you didn't do this, reset your password straight away and contact your ${BRAND} administrator.`,
      ],
    }),
  };
}