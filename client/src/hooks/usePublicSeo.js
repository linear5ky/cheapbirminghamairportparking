import { useEffect } from "react";

function upsertMetaByName(name, content) {
  if (!content) return;
  let el = document.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("name", name);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertMetaByProperty(property, content) {
  if (!content) return;
  let el = document.querySelector(`meta[property="${property}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("property", property);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href) {
  if (!href) return;
  let el = document.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

function stripHtml(html) {
  if (!html) return "";
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  return (tmp.textContent || "").replace(/\s+/g, " ").trim();
}

/** Normalise `tbl_websites.domain` (host or full URL) to an origin without trailing slash. */
export function publicSiteOrigin(publicSite) {
  const raw = (publicSite?.domain || "").trim();
  if (!raw) {
    const { protocol, host } = window.location;
    return `${protocol}//${host}`;
  }
  if (/^https?:\/\//i.test(raw)) return raw.replace(/\/+$/, "");
  return `https://${raw.replace(/\/+$/, "")}`;
}

/**
 * Sets document title, meta description, canonical, and Open Graph tags from
 * the loaded public website config (and optional per-page overrides).
 */
export function usePublicSeo({ publicSite, pageTitle, description, canonicalPath }) {
  useEffect(() => {
    const siteName = publicSite?.siteName?.trim() || "";
    const configuredTitle = publicSite?.pageTitle?.trim() || "";
    const baseTitle = configuredTitle || siteName || "Airport parking";

    let title = pageTitle?.trim() || baseTitle;
    if (pageTitle?.trim() && siteName && !pageTitle.includes(siteName)) {
      title = `${siteName} — ${pageTitle.trim()}`;
    }

    document.title = title;

    const metaDesc =
      description?.trim() ||
      publicSite?.metaDescription?.trim() ||
      stripHtml(publicSite?.introduction) ||
      (siteName ? `Compare parking options and book securely with ${siteName}.` : "");

    if (metaDesc) upsertMetaByName("description", metaDesc.slice(0, 320));

    const path = canonicalPath ?? `${window.location.pathname}${window.location.search}`;
    const pathOnly = String(path).split("?")[0] || "/";
    const canonical = `${publicSiteOrigin(publicSite)}${pathOnly.startsWith("/") ? pathOnly : `/${pathOnly}`}`;
    upsertCanonical(canonical);

    upsertMetaByProperty("og:title", title);
    if (metaDesc) upsertMetaByProperty("og:description", metaDesc.slice(0, 320));
    upsertMetaByProperty("og:url", canonical);
    upsertMetaByProperty("og:type", "website");
  }, [publicSite, pageTitle, description, canonicalPath]);
}