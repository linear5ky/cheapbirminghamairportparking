/**
 * Maps between MERN API shapes and legacy tbl_* columns / values.
 * Legacy tbl_booking.status (see reference-app Booking.php list).
 */
export const LEGACY_BOOKING_STATUS_TO_MERGE = {
  0: "new",
  1: "completed",
  2: "cancelled",
  3: "no_show",
  4: "refunded"
};

export const MERN_BOOKING_STATUS_TO_LEGACY = {
  new: 0,
  confirmed: 1,
  completed: 1,
  cancelled: 2,
  no_show: 3,
  refunded: 4
};

/** MERN paymentStatus -> tbl_booking.is_paid (null = unknown / pending in legacy). */
export function mernPaymentToIsPaid(ps) {
  const s = String(ps || "pending").toLowerCase();
  if (s === "paid") return 1;
  if (s === "failed" || s === "refunded") return 0;
  return null;
}

export function legacyBookingStatusToMern(n) {
  const v = Number(n);
  return LEGACY_BOOKING_STATUS_TO_MERGE[v] ?? "new";
}

export function mernBookingStatusToLegacy(s) {
  return MERN_BOOKING_STATUS_TO_LEGACY[String(s)] ?? 0;
}

export function legacyIsPaidToPaymentStatus(isPaid) {
  if (isPaid === 1 || isPaid === true) return "paid";
  return "pending";
}

/** Guess MERN role slug from tbl_roles.description */
export function roleSlugFromDescription(desc) {
  const d = String(desc || "").toLowerCase();
  if (d.includes("super") || d === "admin") return "admin";
  if (d.includes("admin")) return "admin";
  if (d.includes("operator")) return "operator";
  if (d.includes("driver")) return "driver";
  if (d.includes("supplier")) return "supplier";
  if (d.includes("agent") || d.includes("affiliate")) return "agent";
  return "operator";
}

/** Default role_id when creating users from MERN (override per deployment in env) */
export const DEFAULT_ROLE_ID_OPERATOR = 2;
export const DEFAULT_ROLE_ID_ADMIN = 1;

export function mernRoleToRoleId(role) {
  const r = String(role || "agent").toLowerCase();
  if (r === "admin") return Number(process.env.LEGACY_ROLE_ID_ADMIN || DEFAULT_ROLE_ID_ADMIN);
  return Number(process.env.LEGACY_ROLE_ID_OPERATOR || DEFAULT_ROLE_ID_OPERATOR);
}

export function parseRolePermissionsJson(raw) {
  if (raw == null || raw === "") return [];
  if (Array.isArray(raw)) return raw;
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** tbl_booking_reviews.status tinyint -> MERN */
export function legacyReviewStatusToMern(n) {
  const v = Number(n);
  if (v === 1) return "published";
  if (v === 2) return "hidden";
  if (v === 3) return "deleted";
  return "pending";
}

export function mernReviewStatusToLegacy(s) {
  const m = { pending: 0, published: 1, hidden: 2, deleted: 3 };
  return m[String(s)] ?? 0;
}

/** tbl_promotion_code.type -> discountType */
export function legacyPromoTypeToDiscountType(type) {
  const t = String(type || "").toLowerCase();
  if (t.includes("fixed")) return "fixed";
  return "percent";
}

export function discountTypeToLegacyType(dt) {
  return String(dt) === "fixed" ? "fixed" : "percent";
}

/** MERN API parkingType -> tbl_products.product_type (legacy wizard radio values). */
const MERN_TO_LEGACY_PRODUCT_TYPE = {
  "meet-and-greet": "Meet & Greet",
  "park-and-ride": "Park & Ride",
  "self-park": "Self Park",
  station: "Station",
  "park-and-stroll": "Park & Stroll"
};

export function mernParkingTypeToLegacyProductType(pt) {
  const k = String(pt || "park-and-ride").toLowerCase();
  return MERN_TO_LEGACY_PRODUCT_TYPE[k] || "Park & Ride";
}

/** tbl_products.product_type -> MERN parkingType slug. */
export function legacyProductTypeToMernParking(raw) {
  const s = String(raw || "").trim();
  const exact = Object.entries(MERN_TO_LEGACY_PRODUCT_TYPE).find(([, v]) => v === s);
  if (exact) return exact[0];
  const sl = s.toLowerCase();
  if (sl.includes("meet")) return "meet-and-greet";
  if (sl.includes("stroll")) return "park-and-stroll";
  if (sl === "station") return "station";
  if (sl.includes("self")) return "self-park";
  if (sl.includes("park") && sl.includes("ride")) return "park-and-ride";
  return "park-and-ride";
}
