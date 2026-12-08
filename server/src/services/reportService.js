import { StatusCodes } from "http-status-codes";
import { Booking, BOOKING_FILTER_COL, normalizeLegacyBookingFilter } from "../models/Booking.js";
import { Promotion } from "../models/Promotion.js";
import { AppError } from "../utils/AppError.js";
import { getKnex } from "../db/knex.js";
import { applyMongoWhere } from "../db/mongoWhere.js";
import { T } from "../db/tables.js";
import { scopeBookingMatch } from "../utils/staffScope.js";

const buildDateRange = (fromDate, toDate, key = "createdAt") => {
  if (!fromDate && !toDate) return {};
  return {
    [key]: {
      ...(fromDate ? { $gte: new Date(fromDate) } : {}),
      ...(toDate ? { $lte: new Date(toDate) } : {})
    }
  };
};

/** Every report is limited to the signed-in user's operator/airport scope (see utils/staffScope.js). */
const scoped = (match, scope) => (scope ? { ...match, ...scopeBookingMatch(scope) } : match);

const bookingMatchQb = (qb, extra = {}, scope = null) => {
  applyMongoWhere(qb, normalizeLegacyBookingFilter(scoped(extra, scope)), BOOKING_FILTER_COL);
};

export const reportService = {
  async bookings(filters, scope = null) {
    const query = {
      ...buildDateRange(filters.fromDate, filters.toDate, "createdAt"),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.source ? { source: filters.source } : {}),
      ...(filters.airport ? { airport: new RegExp(filters.airport, "i") } : {})
    };

    const data = await Booking.find(scoped(query, scope))
      .populate("product", "name airport")
      .sort({ createdAt: -1 })
      .limit(500);

    return {
      count: data.length,
      data
    };
  },

  async performance(filters, scope = null) {
    const db = getKnex();
    const match = {
      ...buildDateRange(filters.fromDate, filters.toDate, "createdAt"),
      ...(filters.source ? { source: filters.source } : {}),
      ...(filters.status ? { status: filters.status } : {})
    };
    if (filters.airport) {
      match.airport = new RegExp(filters.airport, "i");
    }

    let q = db(T.bookings);
    bookingMatchQb(q, match, scope);
    const grouped = await q
      .select("source")
      .count("* as bookings")
      .sum("price as revenue")
      .avg("price as avgTicket")
      .groupBy("source")
      .orderBy("revenue", "desc");

    return grouped.map((row) => ({
      source: row.source || "unknown",
      bookings: Number(row.bookings || 0),
      revenue: Number((Number(row.revenue || 0)).toFixed(2)),
      avgTicket: Number((Number(row.avgTicket || 0)).toFixed(2))
    }));
  },

  async refunds(filters, scope = null) {
    const query = {
      ...buildDateRange(filters.fromDate, filters.toDate, "createdAt")
    };
    if (!filters.status) {
      query.status = { $in: ["cancelled", "refunded"] };
    } else if (filters.status === "cancelled" || filters.status === "refunded") {
      query.status = filters.status;
    } else {
      query._id = { $in: [] };
    }
    if (filters.source) {
      query.source = filters.source;
    }

    const items = await Booking.find(scoped(query, scope))
      .populate("product", "name")
      .sort({ createdAt: -1 })
      .limit(500);

    const totalRefund = items.reduce((sum, item) => sum + (item.totalPrice || 0), 0);
    return {
      totalRefund: Number(totalRefund.toFixed(2)),
      count: items.length,
      data: items
    };
  },

  async departureReturn(filters, scope = null) {
    const db = getKnex();
    const from = filters.fromDate ? new Date(filters.fromDate) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const to = filters.toDate ? new Date(filters.toDate) : new Date();
    const airportQ = filters.airport ? { airport: new RegExp(filters.airport, "i") } : {};
    const statusQ = filters.status ? { status: filters.status } : {};

    const depMatch = { departureAt: { $gte: from, $lte: to }, ...airportQ, ...statusQ };
    const retMatch = { returnAt: { $gte: from, $lte: to }, ...airportQ, ...statusQ };
    const creMatch = { createdAt: { $gte: from, $lte: to }, ...airportQ, ...statusQ };

    const runDayAgg = async (sqlDateExpr, match, withRevenue) => {
      let qb = db(T.bookings).select(db.raw(`${sqlDateExpr} as d`));
      bookingMatchQb(qb, match, scope);
      if (withRevenue) {
        return qb.count("* as count").sum("price as revenue").groupBy("d");
      }
      return qb.count("* as count").groupBy("d");
    };

    const [departures, returns, created] = await Promise.all([
      runDayAgg("DATE_FORMAT(depart_at, '%Y-%m-%d')", depMatch, true),
      runDayAgg("DATE_FORMAT(return_at, '%Y-%m-%d')", retMatch, false),
      runDayAgg("DATE_FORMAT(created_at, '%Y-%m-%d')", creMatch, false)
    ]);

    const map = new Map();
    created.forEach((row) =>
      map.set(row.d, { date: row.d, booked: Number(row.count || 0), departure: 0, returned: 0, revenue: 0 })
    );
    departures.forEach((row) => {
      const existing = map.get(row.d) || { date: row.d, booked: 0, departure: 0, returned: 0, revenue: 0 };
      existing.departure = Number(row.count || 0);
      existing.revenue = Number((Number(row.revenue || 0)).toFixed(2));
      map.set(row.d, existing);
    });
    returns.forEach((row) => {
      const existing = map.get(row.d) || { date: row.d, booked: 0, departure: 0, returned: 0, revenue: 0 };
      existing.returned = Number(row.count || 0);
      map.set(row.d, existing);
    });

    return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
  },

  async passengerVolume(filters, scope = null) {
    const db = getKnex();
    const anchor = filters.anchor === "return" ? "returnAt" : "departureAt";
    const col = anchor === "returnAt" ? "return_at" : "depart_at";
    const from = filters.fromDate ? new Date(filters.fromDate) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const to = filters.toDate ? new Date(filters.toDate) : new Date();

    const match = {
      [anchor]: { $gte: from, $lte: to },
      ...(filters.airport ? { airport: new RegExp(filters.airport, "i") } : {}),
      ...(filters.source ? { source: filters.source } : {}),
      ...(filters.status ? { status: filters.status } : {})
    };

    let qb = db(T.bookings);
    bookingMatchQb(qb, match, scope);
    const rows = await qb
      .select(db.raw(`DATE_FORMAT(\`${col}\`, '%Y-%m-%d %H:00') as bucket`))
      .sum("passenger as passengers")
      .count("* as bookings")
      .sum("price as revenue")
      .groupBy("bucket")
      .orderBy("bucket", "asc");

    return rows.map((row) => ({
      bucket: row.bucket,
      passengers: Number(row.passengers || 0),
      bookings: Number(row.bookings || 0),
      revenue: Number((Number(row.revenue || 0)).toFixed(2))
    }));
  },

  async performanceByAirport(filters, scope = null) {
    const db = getKnex();
    const match = {
      ...buildDateRange(filters.fromDate, filters.toDate, "createdAt"),
      ...(filters.airport ? { airport: new RegExp(filters.airport, "i") } : {}),
      ...(filters.source ? { source: filters.source } : {}),
      ...(filters.status ? { status: filters.status } : {})
    };

    let q = db(T.bookings);
    bookingMatchQb(q, match, scope);
    const grouped = await q
      .select("airport", "source")
      .count("* as bookings")
      .sum("price as revenue")
      .sum("passenger as passengers")
      .groupBy("airport", "source")
      .orderBy("revenue", "desc");

    return grouped.map((row) => ({
      airport: row.airport || "—",
      source: row.source || "unknown",
      bookings: Number(row.bookings || 0),
      passengers: Number(row.passengers || 0),
      revenue: Number((Number(row.revenue || 0)).toFixed(2))
    }));
  },

  async promotionReport(filters, scope = null) {
    const db = getKnex();
    const from = new Date(filters.DateFrom);
    const to = new Date(filters.DateTo);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      throw new AppError("Invalid DateFrom or DateTo", StatusCodes.BAD_REQUEST);
    }
    const toEnd = new Date(to);
    toEnd.setHours(23, 59, 59, 999);

    const promoMatch = {};
    if (filters.code?.trim()) {
      promoMatch.code = filters.code.trim().toUpperCase();
    }
    if (filters.website?.trim()) {
      promoMatch.website = filters.website.trim();
    }
    if (filters.agent?.trim() && filters.agent !== "*") {
      promoMatch.agent = filters.agent.trim();
    } else if (filters.includeAllPromotions !== "true") {
      promoMatch.agent = { $exists: true, $nin: [null, ""] };
    }

    const promos = await Promotion.find(promoMatch).sort({ code: 1 }).lean();

    let bookingStatus = {};
    if (!filters.status || filters.status === "") {
      bookingStatus = { status: { $in: ["new", "confirmed", "completed"] } };
    } else if (filters.status === "*") {
      bookingStatus = {};
    } else if (filters.status === "1") {
      bookingStatus = { status: "confirmed" };
    } else {
      bookingStatus = { status: filters.status };
    }

    const rows = [];
    for (const p of promos) {
      let bq = db(T.bookings);
      const m = {
        promoCode: p.code,
        createdAt: { $gte: from, $lte: toEnd },
        ...bookingStatus
      };
      bookingMatchQb(bq, m, scope);
      const [agg] = await bq.count("* as usageCount").sum("price as revenue");
      rows.push({
        promotionId: p._id,
        code: p.code,
        promotionalName: p.promotionalName,
        agent: p.agent,
        website: p.website,
        validFrom: p.validFrom,
        validTo: p.validTo,
        discountType: p.discountType,
        amount: p.amount,
        usageCount: Number(agg?.usageCount || 0),
        revenue: Number((Number(agg?.revenue || 0)).toFixed(2))
      });
    }

    return { data: rows, count: rows.length };
  }
};
