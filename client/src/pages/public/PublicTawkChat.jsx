import { useEffect } from "react";

/**
 * Mirror of legacy `reference-app/public/south/footer.php` Tawk.to embed.
 * The legacy app used a single shared Tawk property for every website (id was hard-coded
 * in `footer.php`, not stored per-site in `tbl_websites`). Operators message customers —
 * including promotion codes — through the Tawk dashboard; the booking site only needs to
 * load the widget script.
 *
 * The property id comes from `VITE_TAWK_PROPERTY_ID` (e.g. `<propertyId>/default`); with none set,
 * no chat widget is loaded.
 *
 * The script is injected once per page load — re-renders on route change won't reload it.
 */
function resolveTawkId() {
  return String(import.meta.env.VITE_TAWK_PROPERTY_ID || "").trim();
}

export function PublicTawkChat() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;

    const propertyId = resolveTawkId();
    if (!propertyId) return;

    const src = `https://embed.tawk.to/${propertyId}`;
    if (document.querySelector(`script[src="${src}"]`)) return;

    window.Tawk_API = window.Tawk_API || {};
    window.Tawk_LoadStart = new Date();

    const s1 = document.createElement("script");
    s1.async = true;
    s1.src = src;
    s1.charset = "UTF-8";
    s1.setAttribute("crossorigin", "*");
    document.body.appendChild(s1);
  }, []);

  return null;
}
