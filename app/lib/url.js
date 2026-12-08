import { sanitizeUrl } from "@braintree/sanitize-url";

/**
 * Normalizes and sanitizes user- or merchant-submitted external website URLs.
 * Returns null if the URL is empty, uses a dangerous scheme (e.g. javascript:, data:),
 * or resolves to "about:blank".
 */
export function sanitizeExternalUrl(rawUrl, { defaultProtocol = "https://" } = {}) {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // First pass catches obfuscated schemes (e.g. java\tscript:, &#106;avascript:)
  const initial = sanitizeUrl(trimmed);
  if (!initial || initial === "about:blank") return null;

  const hasExplicitScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(initial);
  if (hasExplicitScheme && !/^https?:\/\//i.test(initial)) {
    return null;
  }

  const candidate = /^https?:\/\//i.test(initial)
    ? initial
    : `${defaultProtocol}${initial.replace(/^\/+/, "")}`;

  const sanitized = sanitizeUrl(candidate);
  if (!sanitized || sanitized === "about:blank") return null;

  return /^https?:\/\//i.test(sanitized) ? sanitized : null;
}

/**
 * Sanitizes general href values (allows http(s), mailto, tel, and relative app paths).
 * Returns null if the URL is empty or resolves to "about:blank".
 */
export function sanitizeHref(rawUrl) {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const sanitized = sanitizeUrl(trimmed);
  if (!sanitized || sanitized === "about:blank") return null;

  return sanitized;
}

/**
 * Sanitizes internal redirect paths to prevent open redirects or protocol injection.
 */
export function sanitizeRedirectPath(rawPath, fallback = "/") {
  if (typeof rawPath !== "string") return fallback;
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return fallback;
  }
  const sanitized = sanitizeUrl(trimmed);
  if (!sanitized || sanitized === "about:blank" || !sanitized.startsWith("/")) {
    return fallback;
  }
  return sanitized;
}
