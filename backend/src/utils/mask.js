// Shows only the last four digits of an account number, e.g. ******6789.
export function maskAccountNumber(value) {
  const digits = String(value ?? "").replace(/\D/g, "");

  if (!digits) return null;
  if (digits.length <= 4) return "*".repeat(digits.length);

  return `${"*".repeat(digits.length - 4)}${digits.slice(-4)}`;
}