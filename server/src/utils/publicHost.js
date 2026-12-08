/**
 * Normalize a browser hostname or legacy stored domain value for matching.
 * Scheme, path, default port, and leading "www." are stripped; result is lowercase.
 */
export function normalizePublicHost(input) {
  let s = String(input || "").trim().toLowerCase();
  if (!s) return "";
  s = s.replace(/^https?:\/\//, "");
  const slash = s.indexOf("/");
  if (slash >= 0) s = s.slice(0, slash);
  const colon = s.indexOf(":");
  if (colon >= 0) s = s.slice(0, colon);
  s = s.replace(/^www\./, "");
  return s.trim();
}
