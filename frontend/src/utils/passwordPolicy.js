
// Rules for NEW passwords only. Never apply these at login, so that existing
// users can keep signing in with the passwords they already have.

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_BYTES = 72; // bcrypt silently ignores anything longer

const COMMON_WORDS = [
  "password", "passcode", "passwd", "pass", "qwertyuiop", "qwerty",
  "asdfghjkl", "asdfgh", "zxcvbnm", "zxcvbn", "administrator", "admin",
  "welcome", "letmein", "login", "iloveyou", "monkey", "dragon", "football",
  "sunshine", "princess", "changeme", "secret", "master", "default", "test",
  "user", "hello", "easybuy", "nigeria", "jesus", "god", "my", "me", "abc",
];

const COMMON_ONLY = new RegExp(`^(?:${COMMON_WORDS.join("|")})+$`);
const ALPHABET = "abcdefghijklmnopqrstuvwxyz";

const LOOKALIKES = {
  "@": "a",
  "0": "o",
  "1": "i",
  "3": "e",
  "$": "s",
  "5": "s",
};

export function isCommonPassword(password) {
  const lower = password.toLowerCase();

  if (new Set(lower).size < 5) return true;

  // "P@ssw0rd1234!" becomes "password"
  const core = lower
    .replace(/^[^a-z]+|[^a-z]+$/g, "")
    .replace(/[@013$5]/g, (c) => LOOKALIKES[c])
    .replace(/[^a-z]/g, "");

  if (!core) return true;

  return COMMON_ONLY.test(core) || ALPHABET.includes(core);
}

export function getPasswordErrors(password) {
  const errors = [];

  if (password.length < PASSWORD_MIN_LENGTH) {
    errors.push(
      `Password must be at least ${PASSWORD_MIN_LENGTH} characters`
    );
  }

  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
    errors.push(
      `Password is too long (maximum ${PASSWORD_MAX_BYTES} characters, fewer with emoji or accented letters)`
    );
  }

  if (!/[A-Z]/.test(password)) {
    errors.push("Password must include an uppercase letter");
  }

  if (!/[a-z]/.test(password)) {
    errors.push("Password must include a lowercase letter");
  }

  if (!/[0-9]/.test(password)) {
    errors.push("Password must include a number");
  }

  if (!/[^A-Za-z0-9\s]/.test(password)) {
    errors.push("Password must include a special character, such as ! @ # $");
  }

  if (errors.length === 0 && isCommonPassword(password)) {
    errors.push("This password is too common or easy to guess");
  }

  return errors;
}
