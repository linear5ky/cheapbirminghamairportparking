import { randomInt } from "crypto";
import { StatusCodes } from "http-status-codes";
import { legacyBookingStatusToMern, mernBookingStatusToLegacy } from "../db/legacyMaps.js";
import { applyMongoWhere } from "../db/mongoWhere.js";
import { Booking, BOOKING_FILTER_COL, normalizeLegacyBookingFilter } from "../models/Booking.js";
import { Product } from "../models/Product.js";
import { Promotion } from "../models/Promotion.js";
import { AppError } from "../utils/AppError.js";
import { assertBookingInScope, assertProductInScope, scopeBookingMatch } from "../utils/staffScope.js";
import { env } from "../config/env.js";
import { LEGACY_BOOKING_AGENT_OPTIONS } from "../constants/legacyBookingAgents.js";
import { getKnex } from "../db/knex.js";
import { T } from "../db/tables.js";
import { WebsiteConfig } from "../models/WebsiteConfig.js";
import { emailService } from "./emailService.js";
import { bookingPdfService } from "./bookingPdfService.js";
import { sendSmsViaClickSend } from "./smsService.js";
import {
  computeStayDaysLegacy,
  dateFitsOpeningHours,
  findCloseOutMessage,
  quoteProductStay,
  resolveAddonSelection
} from "./productPricingQuoteService.js";

/**
 * `BK-` plus 8 random digits. Customers use the reference to post reviews, so it must not be
 * guessable from the time of booking; it is also checked against existing bookings.
 */
const generateDefaultBookingRef = async () => {
  for (let attempt = 0; attempt < 5; attempt++) {
    const ref = `BK-${String(randomInt(0, 100_000_000)).padStart(8, "0")}`;
    if (!(await Booking.findOne({ bookingRef: ref }))) return ref;
  }
  throw new AppError("Could not allocate a booking reference. Please try again.", StatusCodes.SERVICE_UNAVAILABLE);
};

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Local calendar boundaries for YYYY-MM-DD (matches legacy DATE(col) BETWEEN). */
function localDayBounds(dateFrom, dateTo) {
  const [y0, m0, d0] = dateFrom.split("-").map(Number);
  const [y1, m1, d1] = dateTo.split("-").map(Number);
  if (![y0, m0, d0, y1, m1, d1].every((n) => Number.isFinite(n))) return null;
  const start = new Date(y0, m0 - 1, d0, 0, 0, 0, 0);
  const end = new Date(y1, m1 - 1, d1, 23, 59, 59, 999);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return null;
  return { start, end };
}

/** Legacy `tbl_booking.third_party_rec = 1` or MERN `source` from supplier/channel APIs. */
function thirdPartyBookingsMatch() {
  return {
    $or: [{ thirdPartyRec: 1 }, { source: "supplier" }, { source: /^supplier:/i }]
  };
}

/**
 * Build Mongo-style filter for `Booking.find` from list query params (legacy bookings report).
 * @param {Record<string, unknown>} filters
 */
function buildBookingListFilter(filters) {
  const parts = [];

  if (String(filters.thirdPartyOnly || "").toLowerCase() === "true") {
    parts.push(thirdPartyBookingsMatch());
  }

  const ref = String(filters.bookingRef || filters.reference || "")
    .trim();
  if (ref) parts.push({ bookingRef: ref });

  const surname = String(filters.surname || "").trim();
  if (surname) {
    parts.push({
      $or: [{ surname }, { firstName: surname }]
    });
  }

  const carReg = String(filters.vehicleReg || filters.carReg || "").trim();
  if (carReg) {
    parts.push({ vehicleReg: new RegExp(`^${escapeRegex(carReg)}`, "i") });
  }

  const email = String(filters.email || "").trim();
  if (email) parts.push({ email: email.toLowerCase() });

  const phone = String(filters.phone || filters.contactNumber || "").trim();
  if (phone) parts.push({ phone });

  const st = String(filters.status || "").trim();
  if (st && st.toLowerCase() !== "all") {
    parts.push({ status: mernBookingStatusToLegacy(st) });
  }

  const airport = String(filters.airport || "").trim();
  if (airport && airport.toLowerCase() !== "all") {
    parts.push({ airport });
  }

  const website = String(filters.website || filters.source || "").trim();
  if (website && website !== "*") {
    parts.push({ source: website });
  }

  const dateFrom = String(filters.dateFrom || "").trim();
  const dateTo = String(filters.dateTo || "").trim();
  if (dateFrom && dateTo) {
    const bounds = localDayBounds(dateFrom, dateTo);
    if (bounds) {
      const df = String(filters.dateField || filters.filterDate || "booking").toLowerCase();
      let colKey = "bookedAt";
      if (df === "departure" || df === "departure_at") colKey = "departureAt";
      else if (df === "return" || df === "return_at") colKey = "returnAt";
      parts.push({ [colKey]: { $gte: bounds.start, $lte: bounds.end } });
    }
  }

  const q = String(filters.q || filters.search || "").trim();
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    parts.push({
      $or: [
        { bookingRef: rx },
        { email: rx },
        { vehicleReg: rx },
        { phone: rx },
        { notes: rx },
        { firstName: rx },
        { surname: rx }
      ]
    });
  }

  if (parts.length === 0) return {};
  if (parts.length === 1) return parts[0];
  return { $and: parts };
}

/** @param {Record<string, unknown>} product */
function passesExclusiveWebsite(product, websiteId) {
  const w = websiteId != null ? String(websiteId).trim() : "";
  if (!w || w === "*") return true;
  const ex = product.exclusiveWebsiteId;
  if (ex == null || ex === "" || ex === "*") return true;
  return String(ex) === w;
}

/**
 * Legacy agent dropdown mixes domains and agent codes. Only numeric ids and resolvable
 * domains apply to `exclusive_to_website_id`; agent strings do not filter (matches legacy
 * `create_booking2` SQL which did not scope products by agent).
 */
async function resolveWebsiteExclusiveFilterId(websiteIdRaw) {
  const w = String(websiteIdRaw || "").trim();
  if (!w || w === "*") return "";
  if (/^\d+$/.test(w)) return w;
  if (w.includes(".")) {
    const cfg = await WebsiteConfig.findByDomain(w);
    return cfg ? String(cfg.id) : "";
  }
  return "";
}

function pickOperatorIdForJoin(booking) {
  const legacy = booking.legacyOperatorId;
  if (legacy != null && String(legacy).trim() !== "" && String(legacy) !== "0") {
    const n = Number(legacy);
    if (Number.isFinite(n) && n > 0) return String(n);
  }
  const pid = booking.product?.operatorId;
  if (pid != null && String(pid).trim() !== "" && String(pid) !== "0") {
    const n = Number(pid);
    if (Number.isFinite(n) && n > 0) return String(n);
  }
  return "";
}

/** Resolve `tbl_operators.description` (legacy `booking.operator_id` first, else product). */
async function attachOperatorNames(bookings) {
  if (!bookings.length) return;
  const ids = new Set();
  for (const b of bookings) {
    const oid = pickOperatorIdForJoin(b);
    if (oid) ids.add(Number(oid));
  }
  const list = [...ids];
  if (!list.length) {
    for (const b of bookings) {
      b.operatorName = "";
    }
    return;
  }
  const db = getKnex();
  const rows = await db(T.operators).whereIn("id", list).select("id", "description");
  const map = Object.fromEntries(
    rows.map((r) => [String(r.id), String(r.description || "").trim()])
  );
  for (const b of bookings) {
    const oid = pickOperatorIdForJoin(b);
    b.operatorName = oid && map[oid] != null ? map[oid] : "";
  }
}

function isThirdPartyBookingLike(booking) {
  return Boolean(booking?.thirdPartyRec) || /^supplier/i.test(String(booking?.source || ""));
}

/** RBAC for single-booking reads (list already scopes suppliers via filters). */
function assertUserCanAccessBooking(user, booking) {
  if (!user) {
    throw new AppError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }
  const role = String(user.role || "").toLowerCase();
  if (role === "admin" || role === "operator" || role === "agent") {
    assertBookingInScope(user, booking);
    return;
  }
  if (role === "supplier") {
    if (!isThirdPartyBookingLike(booking)) {
      throw new AppError("Forbidden", StatusCodes.FORBIDDEN);
    }
    const ap = user.airport != null ? String(user.airport).trim() : "";
    if (ap && ap !== "*" && String(booking.airport || "").trim() !== ap) {
      throw new AppError("Forbidden", StatusCodes.FORBIDDEN);
    }
    return;
  }
  throw new AppError("Forbidden", StatusCodes.FORBIDDEN);
}

function assertStaffCanWriteBooking(user) {
  const role = String(user?.role || "").toLowerCase();
  if (role !== "admin" && role !== "operator") {
    throw new AppError("Forbidden", StatusCodes.FORBIDDEN);
  }
}

/** AND the signed-in user's operator/airport scope onto a booking filter (null scope = none). */
const withScope = (query, scope) => {
  const m = scope ? scopeBookingMatch(scope) : {};
  if (!Object.keys(m).length) return query;
  if (!query || !Object.keys(query).length) return m;
  return { $and: [query, m] };
};

/**
 * A code only applies on the website it was made for (its short code), or anywhere when its
 * website is "All", as in the legacy app. `channelCode` is the booking's website short code, or the
 * product's airport code when the booking did not come through a website.
 */
const applyPromoToTotal = async (baseTotal, promoCodeRaw, channelCode) => {
  const raw = String(promoCodeRaw || "").trim();
  if (!raw) return { totalPrice: baseTotal, promoCode: "" };
  const code = raw.toUpperCase();
  const now = new Date();
  const promo = await Promotion.findOne({
    code,
    validFrom: { $lte: now },
    validTo: { $gte: now }
  }).lean();
  if (!promo) return { totalPrice: baseTotal, promoCode: "" };
  const site = String(promo.website || "").trim().toUpperCase();
  if (site !== "ALL" && site !== String(channelCode || "").trim().toUpperCase()) {
    return { totalPrice: baseTotal, promoCode: "" };
  }
  let total = baseTotal;
  if (promo.discountType === "fixed") {
    total = Number(Math.max(0, baseTotal - Number(promo.amount)).toFixed(2));
  } else {
    const pct = Math.min(100, Math.max(0, Number(promo.amount)));
    total = Number((baseTotal * (1 - pct / 100)).toFixed(2));
  }
  return { totalPrice: total, promoCode: code };
};

export const bookingService = {
  async create(payload, options = {}) {
    const paymentProvider = options.paymentProvider || "none";
    const product = await Product.findById(payload.productId);
    if (!product || product.status !== "active") {
      throw new AppError("Selected product is unavailable", StatusCodes.BAD_REQUEST);
    }
    // A product limited to one website can only be booked through that website's checkout.
    // exclusiveWebsiteId is "*" (or empty) when the product is not limited to a website.
    const exclusiveTo = String(product.exclusiveWebsiteId ?? "").trim();
    const isExclusive = exclusiveTo !== "" && exclusiveTo !== "*" && exclusiveTo !== "0";
    if (options.websiteId !== undefined && isExclusive && exclusiveTo !== String(options.websiteId ?? "")) {
      throw new AppError("Selected product is unavailable", StatusCodes.BAD_REQUEST);
    }

    const pObj = product.toObject ? product.toObject() : product;
    const depart = payload.departureAt;
    const ret = payload.returnAt;
    const closeMsg = findCloseOutMessage(pObj, new Date(depart), new Date(ret));
    if (closeMsg) {
      throw new AppError(closeMsg, StatusCodes.BAD_REQUEST);
    }

    let quote;
    const override = options.supplierPriceOverride;
    if (override != null && Number.isFinite(Number(override))) {
      const { addonTotal, selectedAddons, invalidIds } = resolveAddonSelection(pObj, payload.addonIds || []);
      if (invalidIds.length) {
        throw new AppError(`Unknown or inactive add-on: ${invalidIds.join(", ")}`, StatusCodes.BAD_REQUEST);
      }
      const parkingSubtotal = Number(override);
      quote = {
        blocked: false,
        days: computeStayDaysLegacy(depart, ret, pObj),
        parkingSubtotal,
        addonTotal,
        subtotalBeforePromo: Number((parkingSubtotal + addonTotal).toFixed(2)),
        selectedAddons,
        pricingMode: "supplier-override"
      };
    } else {
      quote = await quoteProductStay(pObj, {
        departureAt: depart,
        returnAt: ret,
        addonIds: payload.addonIds
      });
    }

    if (quote.blocked) {
      throw new AppError(quote.reason, StatusCodes.BAD_REQUEST);
    }

    const { totalPrice: subtotalAfterPromo, promoCode } = await applyPromoToTotal(
      quote.subtotalBeforePromo,
      payload.promoCode,
      options.websiteShortCode || product.airport
    );
    const isPublicWebsite = (payload.source || "website") === "website";
    const fee = isPublicWebsite ? Number(env.publicBookingFeeAmount || 0) : 0;
    const totalPrice = Number((Number(subtotalAfterPromo) + (Number.isFinite(fee) ? fee : 0)).toFixed(2));

    const ref = options.bookingRefOverride || (await generateDefaultBookingRef());

    const booking = await Booking.create({
      bookingRef: ref,
      customerName: payload.customerName,
      email: payload.email,
      phone: payload.phone || "",
      vehicleReg: payload.vehicleReg,
      vehicleMake: payload.vehicleMake || "",
      vehicleModel: payload.vehicleModel || "",
      vehicleColour: payload.vehicleColour,
      departureTerminal: payload.departureTerminal,
      returnTerminal: payload.returnTerminal,
      departureFlightNumber: payload.departureFlightNumber,
      returnFlightNumber: payload.returnFlightNumber,
      flightDeparture: payload.flightDeparture || "",
      flightReturn: payload.flightReturn || "",
      departureAt: payload.departureAt,
      returnAt: payload.returnAt,
      days: quote.days,
      passengers: payload.passengers || 1,
      product: product._id,
      airport: product.airport,
      operatorId: product.operatorId,
      parkingSubtotal: quote.parkingSubtotal,
      addonsTotal: quote.addonTotal,
      selectedAddons: quote.selectedAddons,
      totalPrice,
      promoCode,
      source: payload.source || "website",
      notes: payload.notes || "",
      paymentProvider,
      currency: env.defaultCurrency,
      status: options.initialStatus || "new",
      thirdPartyRec: options.thirdPartyRec === true
    });

    if (
      !options.skipConfirmationEmail &&
      paymentProvider !== "stripe" &&
      paymentProvider !== "square"
    ) {
      emailService.sendBookingConfirmation(booking._id).catch(() => {});
    }
    return booking;
  },

  async list(filters = {}, scope = null) {
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(Math.max(1, Number(filters.limit) || 10), 100);
    const skip = (page - 1) * limit;

    const query = withScope(buildBookingListFilter(filters), scope);

    const [items, total] = await Promise.all([
      Booking.find(query)
        .populate("product", "name code airport supplierCode operatorId")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Booking.countDocuments(query)
    ]);
    await attachOperatorNames(items);
    return { items, total, page, limit };
  },

  async updateStatus(id, payload, user) {
    const booking = await Booking.findById(id);
    if (!booking) {
      throw new AppError("Booking not found", StatusCodes.NOT_FOUND);
    }
    assertUserCanAccessBooking(user, booking);

    booking.status = payload.status;
    if (payload.paymentStatus) {
      booking.paymentStatus = payload.paymentStatus;
    }
    await booking.save();
    return booking;
  },

  async metrics(query = {}, scope = null) {
    const db = getKnex();
    const branches = [];
    const base = normalizeLegacyBookingFilter(buildDashboardMetricsMatch(query));
    if (base && Object.keys(base).length) branches.push(base);
    if (String(query.thirdPartyOnly || "").toLowerCase() === "true") {
      branches.push(thirdPartyBookingsMatch());
    }
    const ap = String(query.airport || "").trim();
    if (ap && ap.toLowerCase() !== "all" && ap !== "*") {
      branches.push({ airport: ap });
    }
    const scopeMatch = scope ? scopeBookingMatch(scope) : {};
    if (Object.keys(scopeMatch).length) branches.push(scopeMatch);
    const match =
      branches.length === 0 ? {} : branches.length === 1 ? branches[0] : { $and: branches };

    const filteredBookings = () => {
      const q = db(T.bookings);
      applyMongoWhere(q, match, BOOKING_FILTER_COL);
      return q;
    };

    const [totals, statusRows, dailyRows, recent] = await Promise.all([
      filteredBookings().count("* as totalBookings").sum("price as revenue").first(),
      filteredBookings()
        .select(db.raw("status, COUNT(*) as cnt, COALESCE(SUM(price), 0) as rev"))
        .groupBy("status"),
      filteredBookings()
        .select(db.raw("DATE_FORMAT(created_at, '%Y-%m-%d') as d"))
        .count("* as count")
        .sum("price as revenue")
        .groupBy("d")
        .orderBy("d", "asc"),
      Booking.find(match)
        .sort({ createdAt: -1 })
        .limit(8)
        .populate("product", "name")
        .lean()
    ]);

    const totalBookings = Number(totals?.totalBookings ?? 0);
    const revenue = Number(totals?.revenue ?? 0);

    const byStatusMap = new Map();
    for (const row of statusRows) {
      const label = legacyBookingStatusToMern(row.status);
      const cur = byStatusMap.get(label) || { status: label, count: 0, revenue: 0 };
      cur.count += Number(row.cnt ?? 0);
      cur.revenue += Number(row.rev ?? 0);
      byStatusMap.set(label, cur);
    }
    const byStatus = [...byStatusMap.values()].sort((a, b) => b.count - a.count);

    const daily = dailyRows.map((row) => ({
      date: row.d,
      bookings: Number(row.count ?? 0),
      revenue: Number(row.revenue ?? 0)
    }));

    return {
      totalBookings,
      revenue,
      avgOrderValue: totalBookings > 0 ? Number((revenue / totalBookings).toFixed(2)) : 0,
      byStatus,
      daily,
      recent
    };
  },

  /** Distinct supplier parent codes (legacy airport dropdown → tbl_products.parent). */
  async listDistinctSupplierCodes() {
    const db = getKnex();
    const rows = await db(T.products).whereNull("deleted_at").whereNot("parent", "").select("parent").orderBy("parent");
    const set = new Set();
    for (const r of rows) {
      const c = String(r.parent || "")
        .trim()
        .toUpperCase();
      if (c) set.add(c);
    }
    return [...set].sort();
  },

  /**
   * Legacy `Booking::get_airport_websites` — websites for `tbl_websites.short_code` plus static agents.
   * @param {string} airport supplier / airport code (e.g. BRS), or `*` for all website rows
   */
  async adminAirportWebsites(airport) {
    const code = String(airport || "").trim();
    const db = getKnex();
    let q = db(T.websiteConfigs).select("id", "short_code", "domain", "web_name").orderBy("domain", "asc");
    if (code && code !== "*") {
      q = q.where("short_code", code);
    }
    const rows = await q;
    const websites = rows
      .map((r) => ({
        id: r.id,
        shortCode: String(r.short_code || "").trim(),
        domain: String(r.domain || "").trim(),
        webName: String(r.web_name || "").trim()
      }))
      .filter((w) => w.domain);
    return { websites, agents: LEGACY_BOOKING_AGENT_OPTIONS };
  },

  /**
   * Products quoted for admin “add booking” step 2 (legacy create_booking2 behaviour, simplified).
   * @param {{ supplierCode: string, departureAt: string, returnAt: string, websiteId?: string }} p
   */
  async adminQuotedProducts({ supplierCode, departureAt, returnAt, websiteId }) {
    const sup = String(supplierCode || "")
      .trim()
      .toUpperCase();
    if (!sup) {
      throw new AppError("Airport / supplier code is required", StatusCodes.BAD_REQUEST);
    }

    const depart = new Date(departureAt);
    const ret = new Date(returnAt);
    if (Number.isNaN(depart.getTime()) || Number.isNaN(ret.getTime())) {
      throw new AppError("Invalid departure or return datetime", StatusCodes.BAD_REQUEST);
    }

    const products = await Product.find({ supplierCode: sup, status: "active" }).lean();
    const websiteFilter = await resolveWebsiteExclusiveFilterId(websiteId);
    const results = [];

    for (const p of products) {
      if (!passesExclusiveWebsite(p, websiteFilter)) continue;
      if (!dateFitsOpeningHours(p, depart, ret)) continue;

      try {
        const q = await quoteProductStay(p, {
          departureAt: depart.toISOString(),
          returnAt: ret.toISOString(),
          addonIds: []
        });
        if (q.blocked) continue;
        results.push({
          productId: p._id,
          code: p.code,
          name: p.name,
          airport: p.airport,
          price: Number(Number(q.subtotalBeforePromo).toFixed(2)),
          days: q.days,
          operatorId: p.operatorId || ""
        });
      } catch {
        // skip products that fail to quote
      }
    }

    return results;
  },

  /** Single booking for admin modal / PDF (RBAC: supplier scoped to channel bookings + airport). */
  async getByIdForRequest(id, user) {
    const b = await Booking.findById(id)
      .populate(
        "product",
        "name code airport supplierCode operatorId parkingType telephone usefulInformation arrivalProcedures departureProcedures securityMeasures"
      )
      .lean();
    if (!b) {
      throw new AppError("Booking not found", StatusCodes.NOT_FOUND);
    }
    assertUserCanAccessBooking(user, b);
    await attachOperatorNames([b]);
    const op = String(b.operatorName || "");
    const upper = op.toUpperCase();
    const isCruisePortLayout = upper.includes("PORT") && !upper.includes("AIRPORT");
    return { ...b, viewLayout: { isCruisePortLayout } };
  },

  async patchForStaff(id, user, body) {
    assertStaffCanWriteBooking(user);
    const existing = await Booking.findById(id).lean();
    if (!existing) {
      throw new AppError("Booking not found", StatusCodes.NOT_FOUND);
    }
    assertUserCanAccessBooking(user, existing);
    await new Promise((resolve, reject) => {
      Booking.findByIdAndUpdate(id, body).then(resolve, reject);
    });
    return bookingService.getByIdForRequest(id, user);
  },

  async resendConfirmationForStaff(id, user) {
    assertStaffCanWriteBooking(user);
    const existing = await Booking.findById(id).lean();
    if (!existing) {
      throw new AppError("Booking not found", StatusCodes.NOT_FOUND);
    }
    assertUserCanAccessBooking(user, existing);
    return emailService.sendBookingConfirmation(String(id));
  },

  async streamPdfForRequest(id, user, res) {
    const b = await bookingService.getByIdForRequest(id, user);
    bookingPdfService.streamBookingPdf(res, b);
  },

  /** Legacy “Move booking” product list: quoted alternatives for same supplier + stay dates. */
  async listMoveCandidates(bookingId, user) {
    assertStaffCanWriteBooking(user);
    const booking = await bookingService.getByIdForRequest(bookingId, user);
    const sup = String(booking.product?.supplierCode || "").trim().toUpperCase();
    if (!sup) {
      throw new AppError("Booking has no supplier / airport code on product", StatusCodes.BAD_REQUEST);
    }
    const websiteFilter = await resolveWebsiteExclusiveFilterId(booking.source);
    const departureAt = new Date(booking.departureAt).toISOString();
    const returnAt = new Date(booking.returnAt).toISOString();
    const quoted = await bookingService.adminQuotedProducts({
      supplierCode: sup,
      departureAt,
      returnAt,
      websiteId: websiteFilter || undefined
    });
    const cur = String(booking.product?._id || "");
    return quoted.filter((row) => String(row.productId) !== cur);
  },

  /** Legacy `update_move_booking`: change product and price (and airport from new product). */
  async moveBooking(bookingId, user, { productId, totalPrice }) {
    assertStaffCanWriteBooking(user);
    await bookingService.getByIdForRequest(bookingId, user);
    const productDoc = await Product.findById(productId);
    if (!productDoc || productDoc.status !== "active") {
      throw new AppError("Target product not found or inactive", StatusCodes.BAD_REQUEST);
    }
    const p = productDoc.toObject ? productDoc.toObject() : productDoc;
    assertProductInScope(user, p);
    await new Promise((resolve, reject) => {
      Booking.findByIdAndUpdate(bookingId, {
        product: productId,
        totalPrice: Number(totalPrice),
        airport: p.airport || "",
        operatorId: p.operatorId
      }).then(resolve, reject);
    });
    return bookingService.getByIdForRequest(bookingId, user);
  },

  async sendBookingSmsForStaff(bookingId, user, messageRaw) {
    assertStaffCanWriteBooking(user);
    const booking = await bookingService.getByIdForRequest(bookingId, user);
    const phone = String(booking.phone || "").trim();
    if (!phone) {
      throw new AppError("Booking has no phone number", StatusCodes.BAD_REQUEST);
    }
    const defaultMsg = `Parking booking ${booking.bookingRef}: ${bookingStatusSms(booking)}. Thank you.`;
    const body = String(messageRaw || "").trim() || defaultMsg;
    return sendSmsViaClickSend({
      to: phone,
      body,
      from: undefined
    });
  }
};

function bookingStatusSms(b) {
  const s = String(b?.status || "");
  return s || "update";
}

function buildDashboardMetricsMatch(query) {
  const match = {};
  const fromRaw = query.fromDate != null && String(query.fromDate).trim() !== "" ? String(query.fromDate).trim() : null;
  const toRaw = query.toDate != null && String(query.toDate).trim() !== "" ? String(query.toDate).trim() : null;
  if (fromRaw || toRaw) {
    match.createdAt = {};
    if (fromRaw) match.createdAt.$gte = new Date(fromRaw);
    if (toRaw) match.createdAt.$lte = new Date(toRaw);
  }
  const st = query.status != null ? String(query.status).trim() : "";
  if (st) match.status = st;
  return match;
}
