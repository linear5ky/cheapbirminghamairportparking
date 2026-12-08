import { env } from "../config/env.js";
import { getKnex } from "../db/knex.js";
import { T } from "../db/tables.js";
import { normalizePublicHost } from "../utils/publicHost.js";

const DOMAIN_SPLIT = /[,;|]+/;

function isLikelyIpv4(host) {
  return /^(\d{1,3}\.){3}\d{1,3}$/.test(host);
}

/** @param {string} segment one host or full origin from `tbl_websites.domain` */
function segmentToOrigins(segment) {
  const origins = [];
  const seg = String(segment || "").trim();
  if (!seg) return origins;
  if (/^https?:\/\//i.test(seg)) {
    try {
      origins.push(new URL(seg).origin);
    } catch {
      /* ignore */
    }
    return origins;
  }
  const host = normalizePublicHost(seg);
  if (!host) return origins;
  // Live sites are HTTPS only; plain http is allowed outside production for local testing.
  const schemes = env.nodeEnv === "production" ? ["https"] : ["http", "https"];
  for (const scheme of schemes) {
    origins.push(`${scheme}://${host}`);
    if (!isLikelyIpv4(host) && !host.includes(":")) origins.push(`${scheme}://www.${host}`);
  }
  return origins;
}

function domainFieldToOriginSet(raw) {
  const set = new Set();
  const s = String(raw || "").trim();
  if (!s) return set;
  for (const part of s.split(DOMAIN_SPLIT)) {
    for (const o of segmentToOrigins(part)) set.add(o);
  }
  return set;
}

/** Merged static env origins + `tbl_websites` domains (updated on refresh). */
let mergedOrigins = new Set(env.clientOrigins);

function recomputeMerged(staticOrigins, dynamicSet) {
  mergedOrigins = new Set([...staticOrigins, ...dynamicSet]);
}

export function isCorsOriginAllowed(origin) {
  if (!origin) return true;
  return mergedOrigins.has(origin);
}

/** @returns {string[]} copy for logging */
export function getMergedCorsOriginsSnapshot() {
  return [...mergedOrigins];
}

let refreshInFlight = null;

/**
 * Reload allowed browser origins from `tbl_websites.domain` and merge with `CLIENT_URL` / `CORS_ORIGINS`.
 * Idempotent; concurrent callers share one in-flight refresh.
 */
export async function refreshWebsiteCorsOrigins() {
  if (env.corsMergeWebsiteDomains === false) {
    recomputeMerged(env.clientOrigins, new Set());
    return;
  }
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const db = getKnex();
      const rows = await db(T.websiteConfigs).select("domain").whereNotNull("domain").where("domain", "!=", "");
      const dyn = new Set();
      for (const { domain } of rows) {
        for (const o of domainFieldToOriginSet(domain)) dyn.add(o);
      }
      recomputeMerged(env.clientOrigins, dyn);
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

/** Call after website create/update/delete so CORS picks up new domains without waiting for the poll. */
export async function notifyWebsiteDomainsChangedForCors() {
  await refreshWebsiteCorsOrigins();
}

let pollTimer = null;

export function startWebsiteCorsOriginsPolling() {
  if (pollTimer || env.corsMergeWebsiteDomains === false) return;
  const ms = env.corsWebsiteDomainsPollMs;
  if (!Number.isFinite(ms) || ms < 10_000) return;
  pollTimer = setInterval(() => {
    void refreshWebsiteCorsOrigins().catch(() => {});
  }, ms);
  if (typeof pollTimer.unref === "function") pollTimer.unref();
}
