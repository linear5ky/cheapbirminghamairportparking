/**
 * Quote parking + add-ons from embedded product pricing (bands, ranges, close-outs).
 * Stay length, opening hours, notice period, strict band tiers, DUB day bump, and
 * linked-product pricing follow reference `ApiController::create_booking2` / `bkApiController`.
 */

import { env } from "../config/env.js";
import { Booking } from "../models/Booking.js";
import { Operator } from "../models/Operator.js";
import { Product } from "../models/Product.js";

const WEEK_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export const startOfLocalDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
};

/** `YYYY-MM-DD` in UTC — matches admin pricing `toIsoDayStart` / `T00:00:00.000Z` range rows. */
export const utcYmd = (d) => {
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return "";
  const y = x.getUTCFullYear();
  const m = String(x.getUTCMonth() + 1).padStart(2, "0");
  const day = String(x.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

/** Normalise a range/close-out boundary from DB (`DATE`, `Date`, or ISO string) to `YYYY-MM-DD`. */
export const rangeBoundaryYmd = (v) => {
  if (v == null || v === "") return "";
  if (typeof v === "string") {
    const s = v.trim().slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  }
  return utcYmd(v);
};

/**
 * Calendar `YYYY-MM-DD` for an instant in `timeZone` (aligns public booking local picks with admin range rows).
 * @param {Date|string|number} d
 * @param {string} [timeZone]
 */
export const calendarYmdInPricingTz = (d, timeZone = env.pricingCalendarTimezone) => {
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return "";
  const tz = String(timeZone || "Europe/London").trim() || "Europe/London";
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(x);
  } catch {
    return utcYmd(x);
  }
};

const LONG_WEEKDAY_TO_KEY = {
  sunday: "sunday",
  monday: "monday",
  tuesday: "tuesday",
  wednesday: "wednesday",
  thursday: "thursday",
  friday: "friday",
  saturday: "saturday"
};

/** Weekday key (`monday`…`sunday`) for band matrix lookup in `timeZone`. */
export const weekdayKeyFromPricingTz = (d, timeZone = env.pricingCalendarTimezone) => {
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return "sunday";
  const tz = String(timeZone || "Europe/London").trim() || "Europe/London";
  try {
    const long = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long" }).format(x);
    const k = LONG_WEEKDAY_TO_KEY[long.toLowerCase()];
    if (k) return k;
  } catch {
    /* fall through */
  }
  return WEEK_KEYS[new Date(d).getUTCDay()];
};

/**
 * Legacy `DateTime->diff->format('%a') + 1` on local calendar dates (times ignored).
 * Inclusive day count between departure and return calendar days.
 */
export const dayDiffStayInclusive = (from, to) => {
  const a = new Date(from);
  const b = new Date(to);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 1;
  const ax = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const bx = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  const diffDays = Math.round((bx - ax) / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays + 1);
};

/**
 * Same calendar inclusive days as legacy, plus DUB supplier rule:
 * if `parent`/supplierCode is DUB and arrival clock &lt; return clock (HHMM), add one day.
 */
export const computeStayDaysLegacy = (departureAt, returnAt, product) => {
  let days = dayDiffStayInclusive(departureAt, returnAt);
  const sup = String(product?.supplierCode || "").toUpperCase();
  if (sup === "DUB") {
    const arr = legacyTimeIntFromDate(new Date(departureAt));
    const retT = legacyTimeIntFromDate(new Date(returnAt));
    if (arr < retT) days += 1;
  }
  return days;
};

/** @deprecated Use `dayDiffStayInclusive` or `computeStayDaysLegacy` (includes DUB). */
export const dayDiffStay = dayDiffStayInclusive;

export const legacyTimeToInt = (t) => {
  const s = String(t ?? "")
    .replace(/\D/g, "")
    .padStart(4, "0")
    .slice(-4);
  return parseInt(s, 10) || 0;
};

/** Local HHMM as integer (legacy `0330`-style comparisons). */
export const legacyTimeIntFromDate = (d) => d.getHours() * 100 + d.getMinutes();

/**
 * Legacy `tbl_products`: (`arrivalTime` &gt;= opening AND `departureTime` &lt;= closing) OR 24/7 (`0247`).
 * Here: departure (park) time and return (collect) time vs product opening/closing.
 */
export const dateFitsOpeningHours = (product, depart, ret) => {
  const open = String(product.openingTime || "0247").trim();
  const close = String(product.closingTime || "0247").trim();
  if (open === "0247" && close === "0247") return true;
  const depT = legacyTimeIntFromDate(new Date(depart));
  const retT = legacyTimeIntFromDate(new Date(ret));
  const o = legacyTimeToInt(open);
  const c = legacyTimeToInt(close);
  return depT >= o && retT <= c;
};

/** Hours from now until `departureDateTime` (fractional; negative if departure is in the past). */
export const hoursUntilDeparture = (departureDateTime) => {
  const ms = new Date(departureDateTime).getTime() - Date.now();
  return ms / (1000 * 60 * 60);
};

/**
 * Whole hours from now until departure (floored), matching reference `ApiController::getTimeDifference`:
 * `floor((strtotime("$Y-m-d $H:i:s") - time()) / 3600)` with site `appTimezone` Europe/London.
 * Client should send an ISO instant equivalent to that local wall time (see public `localDateTimeToIso`).
 */
export const wholeHoursUntilDeparture = (departureDateTime) => {
  const ms = new Date(departureDateTime).getTime() - Date.now();
  return Math.floor(ms / (1000 * 60 * 60));
};

const dateInInclusiveRange = (target, rangeFrom, rangeTo) => {
  const t = calendarYmdInPricingTz(target);
  const a = rangeBoundaryYmd(rangeFrom);
  const b = rangeBoundaryYmd(rangeTo);
  if (!t || !a || !b) return false;
  return t >= a && t <= b;
};

/** Close-out interval overlaps stay using pricing-calendar days (see `PRICING_CALENDAR_TIMEZONE`). */
const stayOverlapsCloseOut = (dep, ret, cFrom, cTo) => {
  const depY = calendarYmdInPricingTz(dep);
  const retY = calendarYmdInPricingTz(ret);
  const f = rangeBoundaryYmd(cFrom);
  const t = rangeBoundaryYmd(cTo);
  if (!depY || !retY || !f || !t) return false;
  const d0 = depY <= retY ? depY : retY;
  const d1 = depY <= retY ? retY : depY;
  return f <= d1 && t >= d0;
};

const findBandById = (bands, id) => {
  if (id == null || id === "") return null;
  const s = String(id);
  return (bands || []).find((b) => String(b._id) === s) || null;
};

/**
 * Legacy `tbl_product_band`: pick tier by `name` === day count, or "N+" minimum days (highest matching threshold).
 */
export const parkingTotalFromBand = (band, days) => {
  if (!band) return null;
  const tiers = band.tiers || [];

  const exact = tiers.find((x) => String(x.name) === String(days) || Number(x.name) === days);
  if (exact) return Number(exact.dayRate);

  const plusCandidates = [];
  for (const x of tiers) {
    const m = String(x.name).match(/^(\d+)\s*\+/);
    if (m) plusCandidates.push({ tier: x, min: Number(m[1]) });
  }
  plusCandidates.sort((a, b) => b.min - a.min);
  for (const { tier, min } of plusCandidates) {
    if (days >= min) return Number(tier.dayRate);
  }

  if (Number(band.dayRate) > 0) return Number(band.dayRate);
  return Number(band.dailyRate) * days;
};

const findArrivalDateRange = (product, arrivalDate) => {
  const ranges = product.dateRanges || [];
  for (const r of ranges) {
    if (!r?.dateFrom || !r?.dateTo) continue;
    if (dateInInclusiveRange(arrivalDate, r.dateFrom, r.dateTo)) return r;
  }
  return null;
};

const hasPricingMatrix = (product) => {
  const ranges = product.dateRanges || [];
  const bands = product.rateBands || [];
  return ranges.length > 0 || bands.length > 0;
};

/**
 * @param {object} product
 * @param {Date|string} departureAt
 * @param {Date|string} returnAt
 * @param {{ stayDays?: number }} [opts]
 * @returns {{ days: number, parkingSubtotal: number|null, pricingMode: string }}
 */
export const computeParkingSubtotal = (product, departureAt, returnAt, opts = {}) => {
  const stayDays = opts.stayDays ?? computeStayDaysLegacy(departureAt, returnAt, product);
  const dailyRate = Number(product.dailyRate) || 0;

  const bands = product.rateBands || [];

  if (!hasPricingMatrix(product)) {
    return {
      days: stayDays,
      parkingSubtotal: Number((stayDays * dailyRate).toFixed(2)),
      pricingMode: "daily-fallback"
    };
  }

  const range = findArrivalDateRange(product, departureAt);
  if (!range) {
    return { days: stayDays, parkingSubtotal: null, pricingMode: "missing-range" };
  }

  const wk = weekdayKeyFromPricingTz(departureAt);
  const bandId = range[wk] || "";
  const band = findBandById(bands, bandId);
  if (!band) {
    return { days: stayDays, parkingSubtotal: null, pricingMode: "missing-band" };
  }

  const raw = parkingTotalFromBand(band, stayDays);
  if (raw == null || !Number.isFinite(Number(raw)) || Number(raw) <= 0) {
    return { days: stayDays, parkingSubtotal: null, pricingMode: "missing-tier" };
  }

  return {
    days: stayDays,
    parkingSubtotal: Number(Number(raw).toFixed(2)),
    pricingMode: "band-tier"
  };
};

export const findCloseOutMessage = (product, departureAt, returnAt) => {
  const list = product.closeOuts || [];
  for (const c of list) {
    if (!c?.dateFrom || !c?.dateTo) continue;
    const t = Number(c.closeOutType);
    if (t === 2) {
      if (stayOverlapsCloseOut(departureAt, returnAt, c.dateFrom, c.dateTo)) {
        return "These dates are not available (closed out).";
      }
    } else {
      const touchesArrival = dateInInclusiveRange(departureAt, c.dateFrom, c.dateTo);
      const touchesReturn = dateInInclusiveRange(returnAt, c.dateFrom, c.dateTo);
      if (touchesArrival || touchesReturn) {
        return "Arrival or return date falls in a close-out window (type: no arrival/departure on these dates).";
      }
    }
  }
  return null;
};

/** Bookings active at `arrivalDateTime` (vehicle on-site), legacy-style overlap. */
const countOverlappingAtArrival = async (productIds, arrivalDateTime) => {
  const ids = Array.isArray(productIds) ? productIds.filter(Boolean) : [productIds];
  if (!ids.length) return 0;
  return Booking.countDocuments({
    product: ids.length === 1 ? ids[0] : { $in: ids },
    status: { $in: ["new", "confirmed"] },
    departureAt: { $lte: arrivalDateTime },
    returnAt: { $gt: arrivalDateTime }
  });
};

/**
 * Apply % full surcharge to parking subtotal (after linked product merge).
 * Mode 1: product.capacity vs overlapping bookings on this product.
 * Mode 2: operator.capacity vs overlapping bookings on all products with same linkedOperator.
 */
export const applyCapacitySurcharge = async (product, parkingSubtotal, arrivalDateTime) => {
  const sub = Number(parkingSubtotal);
  if (!Number.isFinite(sub) || sub <= 0) return Number(sub.toFixed(2));
  const mode = Number(product.adjustPricesByCapacity) || 0;
  if (!mode) return Number(sub.toFixed(2));

  let used = 0;
  let denom = 0;

  if (mode === 1) {
    denom = Number(product.capacity) || 0;
    if (denom <= 0 || !product._id) return Number(sub.toFixed(2));
    used = await countOverlappingAtArrival(product._id, new Date(arrivalDateTime));
  } else if (mode === 2 && product.linkedOperator) {
    const op = await Operator.findById(product.linkedOperator).lean();
    if (!op) return Number(sub.toFixed(2));
    denom = Number(op.capacity) || 0;
    if (denom <= 0) return Number(sub.toFixed(2));
    const pids = await Product.pluckIds({
      linkedOperator: product.linkedOperator,
      status: "active"
    });
    used = await countOverlappingAtArrival(pids, new Date(arrivalDateTime));
  } else {
    return Number(sub.toFixed(2));
  }

  const pct = (used / denom) * 100;
  const t1 = product.capacityThresholdOne;
  const t2 = product.capacityThresholdTwo;
  let add = 0;
  if (t2 != null && pct >= Number(t2)) {
    add = sub * ((Number(product.capacityThresholdTwoIncrease) || 0) / 100);
  } else if (t1 != null && pct >= Number(t1)) {
    add = sub * ((Number(product.capacityThresholdOneIncrease) || 0) / 100);
  }
  return Number((sub + add).toFixed(2));
};

export const resolveAddonSelection = (product, addonIds) => {
  const raw = Array.isArray(addonIds) ? addonIds.filter(Boolean).map(String) : [];
  const ids = [...new Set(raw)];
  const addons = product.addons || [];
  let addonTotal = 0;
  const selectedAddons = [];
  const invalidIds = [];

  for (const id of ids) {
    const row = addons.find((a) => a.active !== false && String(a._id) === id);
    if (!row) {
      invalidIds.push(id);
      continue;
    }
    const price = Number(row.price) || 0;
    addonTotal += price;
    selectedAddons.push({
      addonId: row._id,
      name: row.name,
      price
    });
  }

  return {
    addonTotal: Number(addonTotal.toFixed(2)),
    selectedAddons,
    invalidIds
  };
};

/**
 * Legacy linked product: when `linked_product_code` resolves, parking becomes linked band price + `linked_price`,
 * replacing the main product band total (not additive). If the code does not resolve, keep `baseParking`.
 * If it resolves but linked pricing fails, returns `null` (quote should block).
 */
const mergeLinkedProductParking = async (product, departureAt, returnAt, baseParking, stayDays) => {
  const code = (product.linkedProductCode || "").trim();
  if (!code) return baseParking;
  const linked = await Product.findOne({ code, status: "active" }).lean();
  if (!linked) return baseParking;

  const lp = computeParkingSubtotal(linked, departureAt, returnAt, { stayDays });
  if (lp.parkingSubtotal == null) return null;

  const bump = Number(product.linkedPriceAmount) || 0;
  return Number((lp.parkingSubtotal + bump).toFixed(2));
};

/**
 * @param {object} product - lean or doc (must include pricing fields + optional _id)
 * @param {{ departureAt: Date|string, returnAt: Date|string, addonIds?: string[] }} input
 */
export const quoteProductStay = async (product, input) => {
  const departureAt = new Date(input.departureAt);
  const returnAt = new Date(input.returnAt);

  if (Number.isNaN(departureAt.getTime()) || Number.isNaN(returnAt.getTime())) {
    return { blocked: true, reason: "Invalid dates." };
  }
  if (new Date(returnAt).getTime() < new Date(departureAt).getTime()) {
    return { blocked: true, reason: "Return date must be on or after departure." };
  }

  /** Lead-time: same rule as reference `ApiController::create_booking2` (notice_period vs whole hours). */
  const noticeH = Number(product.noticePeriod);
  if (Number.isFinite(noticeH) && noticeH > 0) {
    if (departureAt.getTime() < Date.now()) {
      return {
        blocked: true,
        reason: "The selected arrival date and time are in the past."
      };
    }
    const wholeHoursLeft = wholeHoursUntilDeparture(departureAt);
    if (wholeHoursLeft < noticeH) {
      return {
        blocked: true,
        reason: `This product requires at least ${noticeH} hours' notice before arrival.`
      };
    }
  }

  if (!dateFitsOpeningHours(product, departureAt, returnAt)) {
    return {
      blocked: true,
      reason: "Selected times are outside this product's operating hours."
    };
  }

  const block = findCloseOutMessage(product, departureAt, returnAt);
  if (block) {
    return { blocked: true, reason: block };
  }

  const stayDays = computeStayDaysLegacy(departureAt, returnAt, product);
  let { days, parkingSubtotal, pricingMode } = computeParkingSubtotal(product, departureAt, returnAt, {
    stayDays
  });

  if (parkingSubtotal == null) {
    const hint =
      pricingMode === "missing-range"
        ? "The arrival date is not inside any configured pricing range (or ranges need to cover this calendar day in the configured pricing timezone)."
        : pricingMode === "missing-band"
          ? "This weekday has no band in the range matrix, or the band id does not match a rate band."
          : pricingMode === "missing-tier"
            ? "No tier applies for this stay length, or the band day rate is zero — check band tiers in admin."
            : "Check bands, ranges, and tiers on the product pricing page.";
    return {
      blocked: true,
      reason: `No parking price is configured for these dates. ${hint}`
    };
  }

  const merged = await mergeLinkedProductParking(product, departureAt, returnAt, parkingSubtotal, stayDays);
  if (merged == null) {
    return {
      blocked: true,
      reason:
        "No parking price is configured for these dates. A linked product is set, but its parking price could not be resolved for these dates (check that product’s ranges and bands)."
    };
  }
  parkingSubtotal = merged;

  parkingSubtotal = await applyCapacitySurcharge(product, parkingSubtotal, departureAt);

  const { addonTotal, selectedAddons, invalidIds } = resolveAddonSelection(product, input.addonIds || []);

  if (invalidIds.length) {
    return {
      blocked: true,
      reason: `Unknown or inactive add-on: ${invalidIds.join(", ")}`
    };
  }

  const subtotalBeforePromo = Number((parkingSubtotal + addonTotal).toFixed(2));

  if (!Number.isFinite(subtotalBeforePromo) || subtotalBeforePromo <= 0) {
    return {
      blocked: true,
      reason: "No parking price is configured for these dates."
    };
  }

  return {
    blocked: false,
    days,
    parkingSubtotal,
    addonTotal,
    subtotalBeforePromo,
    selectedAddons,
    pricingMode
  };
};
