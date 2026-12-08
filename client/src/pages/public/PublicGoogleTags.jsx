import { useEffect } from "react";
import { useLocation } from "react-router-dom";

function trimTag(v) {
  if (v == null) return "";
  return String(v).trim();
}

/** Load gtag.js once for `tagId` (GA4 or Google Ads). */
function ensureGtag(tagId) {
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== "function") {
    window.gtag = function gtag() {
      window.dataLayer.push(arguments);
    };
  }
  const scriptUrl = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tagId)}`;
  if (!document.querySelector(`script[src="${scriptUrl}"]`)) {
    const s = document.createElement("script");
    s.async = true;
    s.src = scriptUrl;
    document.head.appendChild(s);
    window.gtag("js", new Date());
  }
}

/**
 * Google Ads conversion for a completed card payment, sent from the payment return page. The
 * booking reference is the transaction id, so Google counts a reloaded page only once.
 */
export function trackPurchaseConversion(publicSite, bookingRef) {
  const convId = trimTag(publicSite?.googleConversionEventId);
  const awId = trimTag(publicSite?.googleAdwordsId);
  const mainId = awId || trimTag(publicSite?.googleAnalyticsId);
  if (!convId || !mainId) return;
  ensureGtag(mainId);
  if (awId) window.gtag("config", awId);
  window.gtag("event", "conversion", { send_to: convId, transaction_id: bookingRef || "" });
}

/**
 * Loads gtag.js and mirrors legacy `reference-app/public/south/footer.php`: GA config and optional
 * Google Ads config. Sends `page_path` on route changes (SPA) so GA4 page views match navigation.
 * The conversion event is sent only after payment (`trackPurchaseConversion`).
 */
export function PublicGoogleTags({ publicSite }) {
  const location = useLocation();
  const gaId = trimTag(publicSite?.googleAnalyticsId);
  const awId = trimTag(publicSite?.googleAdwordsId);
  const mainId = gaId || awId;
  const path = `${location.pathname}${location.search}`;

  useEffect(() => {
    if (!mainId) return;

    ensureGtag(mainId);

    if (gaId) {
      window.gtag("config", gaId, { page_path: path });
    }
    if (awId && awId !== gaId) {
      window.gtag("config", awId, { page_path: path });
    } else if (awId && !gaId) {
      window.gtag("config", awId, { page_path: path });
    }
  }, [mainId, gaId, awId, path, publicSite?.id]);

  return null;
}
