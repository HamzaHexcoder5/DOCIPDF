/**
 * Converts any caught value into copy that is safe and pleasant to show a user.
 *
 * Raw error text routinely carries internals that must never reach the UI —
 * Firebase/Firestore codes, auth UIDs and e-mail addresses, storage paths,
 * stack frames, HTTP statuses, module URLs or whole JSON error dumps. Anything
 * that cannot be positively identified as friendly, app-authored copy is
 * replaced with a plain-language message instead.
 */

/** Plain-language replacements for the failures we can identify precisely. */const KNOWN_PATTERNS: Array<[RegExp, string]> = [  [/auth\/popup-blocked/i, 'Your browser blocked the Google sign-in window. Allow pop-ups for DociPDF, then select Google Drive again.'],
  [/auth\/popup-closed-by-user|auth\/cancelled-popup-request|user-cancelled|popup-closed/i, 'The Google sign-in window was closed before it finished. Please try again.'],
  [/auth\/network-request-failed/i, 'We could not reach the sign-in service. Check your internet connection and try again.'],
  [/auth\/unauthorized-domain/i, 'Google sign-in is not available for this site address yet. Please upload from your device or contact the site owner.'],
  [/auth\/invalid-credential|auth\/invalid-credential|auth\/user-token-expired|auth\/user-disabled/i, 'Your Google session is no longer valid. Please sign in again to continue.'],
  [/auth\/operation-not-allowed|auth\/account-operations-not-allowed/i, 'Google sign-in is temporarily unavailable. Please try again in a few minutes.'],
  [/auth\/too-many-requests/i, 'Too many attempts in a short time. Please wait a minute and try again.'],
  [/auth\/quota-exceeded/i, 'Sign-in is busy right now. Please try again in a minute.'],
  [/firestore\/permission-denied|missing or insufficient permissions/i, 'You do not have permission to do that with the current account.'],
  [/firestore\/unavailable/i, 'We could not reach the service. Check your connection and try again.'],
  [/firestore\/resource-exhausted|firestore\/aborted/i, 'That request could not be completed right now. Please try again shortly.'],
  [/firestore\/not-found/i, 'That record is no longer available.'],
  [/firestore\/failed preconditions/i, 'That action is no longer valid. Please refresh the page and try again.'],
  [/the client is offline/i, 'You appear to be offline. Reconnect and try again.'],
  [/failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed/i, 'This section could not finish loading. Check your connection and try again.'],
  [/fetch failed|failed to fetch|networkerror|load failed|econnrefused|enotfound|etimedout/i, 'We could not reach the server. Check your internet connection and try again.'],
  [/http [45]\d\d|status code 4\d\d|status code 5\d\d/i, 'The request could not be completed. Please try again in a moment.'],
  [/unhandled runtime error|typeerror|referenceerror|rangeerror|syntaxerror/i, 'Something unexpected interrupted that action. Please try again.'],
  [/cannot read propert(y|ies) of null|of undefined/i, 'Something unexpected interrupted that action. Please try again.'],
  [/pdf is encrypted|password required|password-protected/i, 'This PDF is password protected. Remove the password and upload it again.'],
  [/invalid pdf|pdf structure is damaged|could not parse/i, 'We could not read this file. It looks damaged or is not a valid PDF.'],
  [/file too large|exceeds your maximum file size/i, 'This file is larger than your plan allows. Choose a smaller file or upgrade your plan.'],
];

const looksLikeInternalText = (text: string): boolean => {
  const t = text.trim();
  if (!t) return true;
  if (t.length > 240) return true;
  if (t.startsWith('{') || t.startsWith('[')) return true; // JSON dumps
  if (/\bat\s+\S+\s*\(/.test(t)) return true; // stack frames
  if (/https?:\/\/|www\./i.test(t)) return true; // URLs / module paths
  if (/\/src\/|\/node_modules\/|[a-z]:\\/i.test(t)) return true; // file paths
  if (/^\w*Error:|^\s*Error\b/.test(t)) return true; // "TypeError: ..." style
  if (/@firebase|firebase:|firestore|\bauth\/[a-z-]+\b/i.test(t)) return true; // SDK codes
  if (/\bE[0-9]{4,}\b/.test(t) || /\bE[A-Z0-9]{5,}\b/.test(t) || /status code \d{3}|http[ /]?\d{3}/i.test(t)) return true;
  if (/^\d{5,}(:\s*)?$/.test(t)) return true;
  return false;
};

/**
 * Error whose `message` is already safe to display, while `raw` keeps the
 * original diagnostic text for the developer console and for programmatic
 * checks (e.g. permission denials) that must never be shown to the user.
 */
export class AppError extends Error {
  readonly raw?: string;

  constructor(message: string, raw?: string) {
    super(message);
    this.name = 'AppError';
    this.raw = raw;
  }
}

/**
 * @param error   any caught value
 * @param fallback plain-language message used when nothing friendly can be derived
 * @returns copy that is safe to render in a toast, banner or card
 */
export function toUserFacingError(error: unknown, fallback: string): string {
  if (error instanceof AppError) {
    // Constructed by app code with display-safe copy by definition.
    return error.message || fallback;
  }

  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
      ? error
      : error != null && typeof (error as { code?: string }).code === 'string'
      ? String((error as { code: string }).code)
      : '';

  const candidate = raw.trim();
  if (!candidate) return fallback;

  for (const [pattern, friendly] of KNOWN_PATTERNS) {
    if (pattern.test(candidate)) return friendly;
  }

  // App-authored copy (e.g. "Select at least one item to confirm redaction.")
  // never trips any internal marker and is passed through unchanged.
  return looksLikeInternalText(candidate) ? fallback : candidate;
}

/** True when a caught error is a Firestore auth/permission refusal. */
export function isPermissionDenied(error: unknown): boolean {
  const raw =
    error instanceof AppError
      ? error.raw ?? ''
      : error instanceof Error
      ? error.message
      : typeof error === 'string'
      ? error
      : '';
  return /missing or insufficient permissions|firestore\/permission-denied|permission denied/i.test(raw);
}
