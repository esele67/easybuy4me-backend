import crypto from "node:crypto";

import { env } from "../../../config/env.js";
import ApiError from "../../../utils/ApiError.js";

const BASE_URL = "https://api.paystack.co";

async function request(path, { method = "GET", body } = {}) {
  let response;

  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    // Never log headers or the request: they contain the secret key.
    console.error("Paystack request failed:", error.name);
    throw new ApiError(
      502,
      "Unable to reach Paystack right now. Please try again."
    );
  }

  const payload = await response.json().catch(() => null);

  return {
    ok: response.ok && payload?.status === true,
    httpStatus: response.status,
    payload,
  };
}

export async function initializeTransaction({
  email,
  amountKobo,
  reference,
  callbackUrl,
  metadata,
}) {
  const { ok, payload } = await request("/transaction/initialize", {
    method: "POST",
    body: {
      email,
      amount: amountKobo,
      currency: "NGN",
      reference,
      callback_url: callbackUrl,
      metadata,
    },
  });

  if (!ok || !payload?.data?.authorization_url) {
    console.error("Paystack initialize rejected:", payload?.message);
    throw new ApiError(
      502,
      "Paystack could not start this payment. Please try again."
    );
  }

  return payload.data;
}

/**
 * Returns Paystack's transaction data, or null when Paystack has no record of
 * the reference yet. Throws when Paystack cannot be reached.
 */
export async function verifyTransaction(reference) {
  const { ok, httpStatus, payload } = await request(
    `/transaction/verify/${encodeURIComponent(reference)}`
  );

  if (ok) return payload.data;
  if (httpStatus === 404) return null;

  console.error("Paystack verify rejected:", httpStatus, payload?.message);
  throw new ApiError(
    502,
    "Unable to confirm the payment with Paystack right now."
  );
}

/** Checks the x-paystack-signature header against the RAW request body. */
export function isValidSignature(rawBody, signature) {
  if (!signature || !Buffer.isBuffer(rawBody)) return false;

  const expected = crypto
    .createHmac("sha512", env.PAYSTACK_SECRET_KEY)
    .update(rawBody)
    .digest("hex");

  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));

  return a.length === b.length && crypto.timingSafeEqual(a, b);
}