import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../services/api.js";

/** Append `?id=` or `?domain=` so public routes keep the same website as the booking home page. */
export function pathWithPublicSiteQuery(path, searchSuffix) {
  const q = (searchSuffix || "").replace(/^\?/, "");
  return q ? `${path}?${q}` : path;
}

/**
 * Loads `/website/config` using the same rules as the public booking page
 * (`id` / `code` query, else `domain` query, else current hostname).
 */
export function usePublicWebsiteConfig() {
  const [searchParams] = useSearchParams();
  const domainOverride = searchParams.get("domain");
  const websiteIdOverride = searchParams.get("id") || searchParams.get("code");

  const searchSuffix = useMemo(() => {
    const p = new URLSearchParams();
    const idStr = (websiteIdOverride || "").trim();
    if (idStr && /^\d+$/.test(idStr) && Number(idStr) > 0) {
      p.set("id", idStr);
      return `?${p.toString()}`;
    }
    const dom = (domainOverride || "").trim();
    if (dom) {
      p.set("domain", dom);
      return `?${p.toString()}`;
    }
    return "";
  }, [domainOverride, websiteIdOverride]);

  const [publicSite, setPublicSite] = useState(null);
  const [configReady, setConfigReady] = useState(false);

  useEffect(() => {
    const idStr = (websiteIdOverride || "").trim();
    const host = (domainOverride || window.location.hostname || "").trim().toLowerCase() || "localhost";
    const qs =
      idStr && /^\d+$/.test(idStr) && Number(idStr) > 0
        ? `id=${encodeURIComponent(idStr)}`
        : `domain=${encodeURIComponent(host)}`;
    let cancelled = false;
    setConfigReady(false);
    (async () => {
      try {
        const res = await api.request(`/website/config?${qs}`);
        if (!cancelled) setPublicSite(res.data ?? null);
      } catch {
        if (!cancelled) setPublicSite(null);
      } finally {
        if (!cancelled) setConfigReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [domainOverride, websiteIdOverride]);

  return {
    publicSite,
    configReady,
    searchSuffix,
    domainOverride,
    websiteIdOverride
  };
}
