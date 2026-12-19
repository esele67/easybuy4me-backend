import ApiError from "./ApiError.js";

const INVALID_PHONE_MESSAGE =
  "Enter a valid phone number, e.g. 08012345678 or +2348012345678";

// One storage format for every phone number:
//  - Nigerian mobile numbers (080..., 070..., 090..., 234..., +234...) are
//    stored as +234XXXXXXXXXX.
//  - Other international numbers are accepted in E.164 form (+ and 8 to 15
//    digits) and stored as given, so legitimate foreign numbers are not
//    rejected.
export function normalizePhone(input) {
  let value = String(input ?? "").replace(/[\s\-().]/g, "");

  if (value.startsWith("00")) value = `+${value.slice(2)}`;

  const nigerian =
    /^0([789]\d{9})$/.exec(value) ||
    /^234([789]\d{9})$/.exec(value) ||
    /^\+234([789]\d{9})$/.exec(value);

  if (nigerian) return `+234${nigerian[1]}`;

  // +234 numbers must satisfy the Nigerian mobile rule above.
  if (/^\+[1-9]\d{7,14}$/.test(value) && !value.startsWith("+234")) {
    return value;
  }

  throw new ApiError(400, INVALID_PHONE_MESSAGE);
}

// Every format a Nigerian number may already be stored in, so duplicates saved
// before this normalisation (for example "08012345678") are still caught.
export function phoneVariants(normalized) {
  const match = /^\+234([789]\d{9})$/.exec(normalized);

  return match
    ? [normalized, `0${match[1]}`, `234${match[1]}`]
    : [normalized];
}