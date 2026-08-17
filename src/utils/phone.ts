// utils/phone.ts — single source of truth for phone number formatting.
//
// The UI everywhere (LoginScreen, PhoneEntryScreen, VerificationScreen)
// collects numbers in the local "03XXXXXXXXX" format users are used to
// typing. But Supabase Auth's phone provider forwards whatever string it's
// given straight to the SMS gateway (Vonage), and SMS gateways require
// E.164 international format (+92XXXXXXXXXX) to route the message — a bare
// "03XXXXXXXXX" string has no country code and silently fails to send.
//
// Every call into supabase.auth (signInWithOtp, verifyOtp,
// signInWithPassword) must use the SAME normalized format, or existing
// users' auth.users.phone records won't match on login/verify. Always go
// through toE164() before talking to Supabase.

const LOCAL_PHONE_REGEX = /^03\d{9}$/;

/** Validates the local "03XXXXXXXXX" format used throughout the app's UI. */
export function isValidLocalPhone(phone: string): boolean {
  return LOCAL_PHONE_REGEX.test((phone || '').trim());
}

/**
 * Converts a local Pakistani number ("03001234567") to E.164
 * ("+923001234567") for use with Supabase Auth / Vonage.
 * Throws if the input isn't a valid local number.
 */
export function toE164(localPhone: string): string {
  const trimmed = (localPhone || '').trim();
  if (!isValidLocalPhone(trimmed)) {
    throw new Error('Phone number 03 se shuru aur 11 digits ka hona chahiye');
  }
  // "03001234567" -> drop leading 0, prefix +92 -> "+923001234567"
  return `+92${trimmed.slice(1)}`;
}

/**
 * Converts an E.164 number ("+923001234567") back to local display format
 * ("03001234567"). Useful for showing the number back in the UI.
 */
export function toLocalDisplay(e164Phone: string): string {
  const trimmed = (e164Phone || '').trim();
  if (trimmed.startsWith('+92')) {
    return `0${trimmed.slice(3)}`;
  }
  return trimmed;
}
