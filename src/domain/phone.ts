import { parsePhoneNumberFromString } from "libphonenumber-js";

/**
 * Customer phones are stored in E.164 (owner decision), e.g. +96171123456, so the phone typed
 * at checkout and the one typed to track an order (FR-058) always compare equal.
 * Numbers without a country code are read as Lebanese (71 123 456, 03-123456); other countries
 * need +<code> or 00<code>. Returns null when the number is not a valid phone number.
 */
export function normalisePhone(input: string): string | null {
  const cleaned = input.trim().replace(/^00/, "+");
  const parsed = parsePhoneNumberFromString(cleaned, "LB");
  if (!parsed || !parsed.isValid()) return null;
  return parsed.number;
}
