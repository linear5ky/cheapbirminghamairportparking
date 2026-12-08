import { env } from "./env.js";

/** HttpOnly cookie name for the opaque refresh token (never exposed to JS). */
export const REFRESH_COOKIE_NAME = "booking_rt";

/** Shared shape for Set-Cookie and Clear-Cookie (browsers require matching flags). */
function refreshCookieShared() {
  const crossSite = env.refreshCookieCrossSite;
  const sameSite = crossSite ? "none" : env.refreshCookieSameSite;
  const secure = crossSite ? true : env.refreshCookieSecure;
  const base = {
    httpOnly: true,
    secure,
    sameSite,
    path: "/"
  };
  if (env.refreshCookieDomain) {
    base.domain = env.refreshCookieDomain;
  }
  return base;
}

export function refreshCookieOptions() {
  const maxAgeMs = env.jwtRefreshExpiresDays * 24 * 60 * 60 * 1000;
  return { ...refreshCookieShared(), maxAge: maxAgeMs };
}

export function attachRefreshCookie(res, plainRefreshToken) {
  if (!plainRefreshToken) return;
  res.cookie(REFRESH_COOKIE_NAME, plainRefreshToken, refreshCookieOptions());
}

export function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieShared());
}

export function readRefreshCookie(req) {
  const v = req.cookies?.[REFRESH_COOKIE_NAME];
  return typeof v === "string" && v.length >= 20 ? v : null;
}
