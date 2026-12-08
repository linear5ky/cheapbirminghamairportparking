import { env } from "../config/env.js";
import { normalizePublicHost } from "./publicHost.js";

/**
 * Reference `public/south/var.php`: `payment_redirection === 'self'` uses this site’s domain for `payments.php`.
 * When set to another domain, card checkout is handled on that host’s legacy `payments.php`.
 *
 * @param {string|undefined|null} paymentRedirection raw `tbl_websites.payment_redirection`
 * @param {string|undefined|null} websiteDomain raw `tbl_websites.domain` (first host if comma-separated)
 */
export function legacyPaymentsHost(paymentRedirection, websiteDomain) {
  const pr = String(paymentRedirection || "").trim();
  if (!pr || pr.toLowerCase() === "self") {
    const first = String(websiteDomain || "")
      .split(/[,;|]+/)[0]
      .trim();
    return normalizePublicHost(first);
  }
  return normalizePublicHost(pr);
}

/** True when card payments should be handed off to `https://{otherHost}/payments.php` (reference `confirmation.php`). */
export function isLegacyExternalPaymentHost(paymentRedirection, websiteDomain) {
  const site = normalizePublicHost(
    String(websiteDomain || "")
      .split(/[,;|]+/)[0]
      .trim()
  );
  const target = legacyPaymentsHost(paymentRedirection, websiteDomain);
  if (!target) return false;
  if (!site) return String(paymentRedirection || "").trim().toLowerCase() !== "self";
  return target !== site;
}

function ymdFromIso(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function hhmmFromIso(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "0000";
  return `${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * Reference `confirmation.php` redirect to `https://{host}/payments.php?...`
 * @param {string} host normalized hostname (no scheme/port)
 * @param {Record<string, unknown>} booking created row (bookingRef, departureAt, etc.)
 * @param {{ productName?: string, websiteCode?: string, websiteId?: number }} meta
 */
export function buildLegacyPaymentsPhpUrl(host, booking, meta = {}) {
  const total = Number(booking.totalPrice || 0);
  const fee =
    String(booking.source || "website").toLowerCase() === "website"
      ? Number(env.publicBookingFeeAmount || 0)
      : 0;
  const priceNum =
    Number.isFinite(fee) && fee > 0
      ? Math.max(0, Number((total - fee).toFixed(2)))
      : Number((Number(booking.parkingSubtotal || 0) + Number(booking.addonsTotal || 0)).toFixed(2));
  const price = priceNum.toFixed(2);
  const new_price = total.toFixed(2);
  const q = new URLSearchParams({
    price,
    new_price,
    ref_id: String(booking.bookingRef || ""),
    selectedDate: ymdFromIso(booking.departureAt),
    changedDate: ymdFromIso(booking.returnAt),
    arrivalTime: hhmmFromIso(booking.departureAt),
    departureTime: hhmmFromIso(booking.returnAt),
    p_name: String(meta.productName || "Parking"),
    airport: String(booking.airport || ""),
    booking_last_inserted_id: String(booking._id || ""),
    email: String(booking.email || ""),
    code: String(meta.websiteCode ?? meta.websiteId ?? "")
  });
  return `https://${host}/payments.php?${q.toString()}`;
}
