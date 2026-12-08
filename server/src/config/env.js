import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { normalizePublicHost } from "../utils/publicHost.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, "..", "..");

const nodeEnv = process.env.NODE_ENV || "development";

/** Base file, then `.env.development` / `.env.production` overrides (same pattern as Vite on the client). */
dotenv.config({ path: path.join(serverRoot, ".env") });
dotenv.config({ path: path.join(serverRoot, `.env.${nodeEnv}`), override: true });

/**
 * Static browser origins for CORS (`CLIENT_URL` + optional `CORS_ORIGINS`, comma-separated).
 * At runtime the server merges additional origins from each `tbl_websites.domain` unless `CORS_MERGE_WEBSITE_DOMAINS=false`.
 * Use the exact origin shown in the address bar (scheme + host + port) for entries here.
 */
function parseClientOrigins(clientUrlRaw, corsOriginsExtraRaw) {
  const fallback = "http://localhost:5173";
  const primary = String(clientUrlRaw || fallback)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const extra = String(corsOriginsExtraRaw || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const merged = [...primary, ...extra];
  const deduped = [...new Set(merged)];
  return deduped.length > 0 ? deduped : [fallback];
}

const clientOrigins = parseClientOrigins(process.env.CLIENT_URL, process.env.CORS_ORIGINS);

/** Optional `host=websiteId` pairs (comma-separated) when DNS host must map to a site whose DB `domain` is different (e.g. legacy IP). */
function parsePublicWebsiteHostMap(raw) {
  const m = new Map();
  for (const part of String(raw || "").split(",")) {
    const s = part.trim();
    const eq = s.indexOf("=");
    if (eq < 1) continue;
    const host = normalizePublicHost(s.slice(0, eq));
    const id = Number(s.slice(eq + 1).trim());
    if (host && Number.isInteger(id) && id > 0) m.set(host, id);
  }
  return m;
}

const publicWebsiteHostMap = parsePublicWebsiteHostMap(process.env.PUBLIC_WEBSITE_HOST_MAP);

function parseTrustProxy(raw) {
  const v = String(raw ?? "").trim();
  if (v === "") return "loopback";
  if (v === "false") return false;
  if (/^\d+$/.test(v)) return Number(v);
  return v;
}

export const env = {
  nodeEnv,
  port: Number(process.env.PORT || 5000),
  /** Same MySQL as CodeIgniter `reference-app` (.env `database.default.*`). */
  mysql: {
    host:
      process.env.MYSQL_HOST ||
      process.env.DATABASE_HOSTNAME ||
      process.env["database.default.hostname"] ||
      "localhost",
    port: Number(
      process.env.MYSQL_PORT || process.env.DATABASE_PORT || process.env["database.default.port"] || 3306
    ),
    user:
      process.env.MYSQL_USER ||
      process.env.DATABASE_USERNAME ||
      process.env["database.default.username"] ||
      "root",
    password:
      process.env.MYSQL_PASSWORD ||
      process.env.DATABASE_PASSWORD ||
      process.env["database.default.password"] ||
      "",
    database:
      process.env.MYSQL_DATABASE ||
      process.env.DATABASE_DATABASE ||
      process.env["database.default.database"] ||
      "booking"
  },
  jwtSecret: process.env.JWT_SECRET || "",
  /**
   * Express `trust proxy`: which proxies may report the visitor's IP (X-Forwarded-For). Default
   * `loopback` suits a proxy on the same server (docs/GO_LIVE.md) and ignores the header from anyone
   * else, so it cannot be spoofed to dodge rate limits. Use the proxy's address if it runs elsewhere.
   */
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  /** @deprecated use jwtAccessExpiresIn */
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "2h",
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || process.env.JWT_EXPIRES_IN || "15m",
  jwtRefreshExpiresDays: Number(process.env.JWT_REFRESH_EXPIRES_DAYS || 7),
  /** All browser origins allowed for CORS (`CLIENT_URL` + optional `CORS_ORIGINS`, comma-separated). */
  clientOrigins,
  /** First entry in `clientOrigins` (canonical SPA URL when you need a single string). */
  clientUrl: clientOrigins[0],
  /**
   * When not `false`, CORS also allows origins derived from every `tbl_websites.domain` (comma/semicolon/pipe
   * separated, optional `http(s)://`), merged with `CLIENT_URL` / `CORS_ORIGINS`. Refreshed on startup,
   * periodically, and after admin website create/update/delete. Set `CORS_MERGE_WEBSITE_DOMAINS=false` to disable.
   */
  corsMergeWebsiteDomains: process.env.CORS_MERGE_WEBSITE_DOMAINS !== "false",
  /** How often to re-read website domains from DB (ms). Default 5 minutes. */
  corsWebsiteDomainsPollMs: Math.max(10_000, Number(process.env.CORS_WEBSITE_DOMAINS_POLL_MS || 300_000)),
  /** Map of normalized public hostname → `tbl_websites.id` (see `PUBLIC_WEBSITE_HOST_MAP`). */
  publicWebsiteHostMap,
  /**
   * Refresh cookie `Secure` flag. Default: off in development, on in production.
   * Set `REFRESH_COOKIE_SECURE=false` when the API is only served over HTTP (not recommended; breaks most cross-site setups).
   */
  refreshCookieSecure: (() => {
    if (process.env.REFRESH_COOKIE_SECURE === "false") return false;
    if (process.env.REFRESH_COOKIE_SECURE === "true") return true;
    return process.env.NODE_ENV === "production";
  })(),
  /**
   * When true, refresh cookie is sent on cross-site XHR (SPA host ≠ API host): SameSite=None + Secure.
   * Requires HTTPS on the API (browsers reject Secure cookies on plain HTTP).
   */
  refreshCookieCrossSite: process.env.REFRESH_COOKIE_CROSS_SITE === "true",
  /**
   * lax: typical SPA dev (localhost:5173 → localhost:5000) — same site, cookie sent.
   * Ignored when `refreshCookieCrossSite` is true (forces `none`).
   */
  refreshCookieSameSite: (() => {
    const raw = (process.env.REFRESH_COOKIE_SAMESITE || "lax").toLowerCase();
    return ["strict", "lax", "none"].includes(raw) ? raw : "lax";
  })(),
  /** Optional e.g. .example.com when API and app are on sibling subdomains. */
  refreshCookieDomain: (process.env.REFRESH_COOKIE_DOMAIN || "").trim() || undefined,
  defaultCurrency: (process.env.DEFAULT_CURRENCY || "gbp").toLowerCase(),
  /**
   * Legacy `public/south/confirmation.php` booking fee (e.g. £1.95) added after promo on public `source: website` bookings.
   * Set `PUBLIC_BOOKING_FEE_AMOUNT=0` to disable.
   */
  publicBookingFeeAmount: (() => {
    const v = Number(process.env.PUBLIC_BOOKING_FEE_AMOUNT);
    if (Number.isFinite(v) && v >= 0) return v;
    return 1.95;
  })(),
  /**
   * IANA zone for interpreting arrival/return calendar days against `tbl_ranges` / close-outs.
   * Public booking sends local wall times as ISO instants; pure UTC calendar matching can fall outside
   * configured ranges (e.g. UK BST midnight). Default matches typical UK airport products.
   */
  pricingCalendarTimezone: (process.env.PRICING_CALENDAR_TIMEZONE || "Europe/London").trim() || "Europe/London",
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || "",
  /** One signing secret per Stripe account the websites use (comma separated). */
  stripeWebhookSecrets: String(process.env.STRIPE_WEBHOOK_SECRET || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  stripePublishableKey: process.env.STRIPE_PUBLISHABLE_KEY || "",
  squareAccessToken: process.env.SQUARE_ACCESS_TOKEN || "",
  squareLocationId: process.env.SQUARE_LOCATION_ID || "",
  squareEnvironment: process.env.SQUARE_ENVIRONMENT || "sandbox",
  squareWebhookSignatureKey: process.env.SQUARE_WEBHOOK_SIGNATURE_KEY || "",
  /** Optional ClickSend (SMS from admin booking modal). */
  clickSendUsername: (process.env.CLICKSEND_USERNAME || "").trim(),
  clickSendApiKey: (process.env.CLICKSEND_API_KEY || "").trim(),
  clickSendFrom: (process.env.CLICKSEND_FROM || "").trim().slice(0, 11)
};

/**
 * Anyone who knows the JWT secret can sign an admin login, so the server refuses to start with a
 * missing, short or placeholder value instead of falling back to a guessable default.
 */
export function assertSecureConfig(config = env) {
  const secret = String(config.jwtSecret || "");
  if (secret.length < 32 || /change-?me|replace|your[-_ ]|example/i.test(secret)) {
    throw new Error(
      "JWT_SECRET must be a random value of at least 32 characters (generate one with: openssl rand -hex 48)."
    );
  }
}
