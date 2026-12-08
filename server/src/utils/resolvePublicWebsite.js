import { env } from "../config/env.js";
import { WebsiteConfig } from "../models/WebsiteConfig.js";
import { normalizePublicHost } from "./publicHost.js";

/**
 * Resolve `tbl_websites` row for the public SPA (same rules as `GET /website/config`).
 * @param {{ id?: string|number, code?: string|number, domain?: string, hostname?: string }} q
 */
export async function resolvePublicWebsite(q) {
  const rawId = q.id ?? q.code;
  const idStr = rawId != null ? String(rawId).trim() : "";
  const domainInput = String(q.domain || q.hostname || "").trim();

  if (idStr && /^\d+$/.test(idStr) && Number(idStr) > 0) {
    return WebsiteConfig.findById(Number(idStr));
  }

  const hostNorm = normalizePublicHost(domainInput);
  const mappedId = hostNorm ? env.publicWebsiteHostMap.get(hostNorm) : undefined;
  if (mappedId != null) {
    const w = await WebsiteConfig.findById(mappedId);
    if (w) return w;
  }
  return WebsiteConfig.findByDomain(domainInput);
}
