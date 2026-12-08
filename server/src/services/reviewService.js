import { StatusCodes } from "http-status-codes";
import { Booking } from "../models/Booking.js";
import { Review } from "../models/Review.js";
import { AppError } from "../utils/AppError.js";
import { getKnex } from "../db/knex.js";
import { T } from "../db/tables.js";
import { mernReviewStatusToLegacy } from "../db/legacyMaps.js";
import { bookingInScope } from "../utils/staffScope.js";

/** Legacy tbl_booking_reviews.status: pending + published (exclude hidden/deleted). */
const VISIBLE_REVIEW_STATUSES = [
  mernReviewStatusToLegacy("pending"),
  mernReviewStatusToLegacy("published")
];

/**
 * tbl_booking_reviews.website_code holds the website's id (as in the legacy app), while the public
 * site sends its short code. Accept either, so each website only shows its own reviews.
 */
async function resolveWebsiteId(code) {
  const raw = String(code ?? "").trim();
  if (/^\d+$/.test(raw)) return Number(raw);
  if (!raw) return null;
  const row = await getKnex()(T.websiteConfigs)
    .whereRaw("UPPER(TRIM(short_code)) = ?", [raw.toUpperCase()])
    .first("id");
  return row ? Number(row.id) : null;
}

/**
 * Reviews have no airport or operator of their own: they belong to a booking (by reference). Returns
 * the references of reviews whose booking matches the airport filter and the staff scope, or null
 * when nothing limits the list.
 */
async function matchingReferences(scope, airport) {
  if (scope?.none) return [];
  if (!scope?.operatorId && !scope?.airport && !airport) return null;
  const db = getKnex();
  const bookings = db(T.bookings).select("reference");
  if (scope?.operatorId) bookings.where("operator_id", scope.operatorId);
  if (scope?.airport) bookings.where("airport", scope.airport);
  if (airport) bookings.where("airport", airport);
  const rows = await db(T.reviews).whereIn("reference", bookings).select("reference");
  return rows.map((r) => r.reference);
}

export const reviewService = {
  async listPublic(websiteCode) {
    const websiteId = await resolveWebsiteId(websiteCode);
    if (!websiteId) return [];
    // Only moderated reviews are public; new ones wait in the admin Reviews list.
    return Review.find({
      websiteCode: websiteId,
      status: "published"
    })
      .sort({ createdAt: -1 })
      .limit(50);
  },

  /** One review per real booking; an existing review is never overwritten from the public site. */
  async add(payload) {
    const reference = String(payload.reference || "").trim();
    const websiteId = await resolveWebsiteId(payload.websiteCode);
    if (!websiteId) {
      throw new AppError("Unknown website.", StatusCodes.BAD_REQUEST);
    }
    const booking = await Booking.findOne({ bookingRef: reference });
    if (!booking) {
      throw new AppError("We could not find a booking with that reference.", StatusCodes.BAD_REQUEST);
    }
    if ((await Review.find({ reference }).limit(1)).length > 0) {
      throw new AppError("A review has already been submitted for this booking.", StatusCodes.CONFLICT);
    }

    return Review.findOneAndUpdate(
      { reference },
      {
        websiteCode: websiteId,
        booking: booking._id,
        customerName: booking.customerName || "",
        airport: booking.airport || "",
        rating: payload.rating,
        description: payload.description || "",
        status: "pending"
      },
      { upsert: true, new: true }
    );
  },

  async adminList(filters, scope = null) {
    const references = await matchingReferences(scope, filters.airport);
    const query = {
      status: { $ne: "deleted" },
      ...(references ? { reference: { $in: references } } : {}),
      ...(filters.rating ? { rating: Number(filters.rating) } : {})
    };

    return Review.find(query).sort({ createdAt: -1 }).limit(250);
  },

  async updateStatus(id, status, scope = null) {
    const review = await Review.findById(id);
    if (!review) throw new AppError("Review not found", StatusCodes.NOT_FOUND);
    if (scope && (scope.none || scope.operatorId || scope.airport)) {
      const booking = await Booking.findOne({ bookingRef: review.reference });
      if (!booking || !bookingInScope(scope, booking)) {
        throw new AppError("Review not found", StatusCodes.NOT_FOUND);
      }
    }
    review.status = status;
    await review.save();
    return review;
  },

  async stats(scope = null) {
    if (scope?.none) return [];
    const db = getKnex();
    const q = db({ r: T.reviews })
      .leftJoin({ b: T.bookings }, "b.reference", "r.reference")
      .whereIn("r.status", VISIBLE_REVIEW_STATUSES);
    if (scope?.operatorId) q.where("b.operator_id", scope.operatorId);
    if (scope?.airport) q.where("b.airport", scope.airport);
    const grouped = await q
      .select(
        db.raw("b.airport as airport"),
        db.raw("COUNT(*) as total"),
        db.raw("AVG(r.rating) as average"),
        db.raw("SUM(CASE WHEN r.rating = 1 THEN 1 ELSE 0 END) as oneStar"),
        db.raw("SUM(CASE WHEN r.rating = 2 THEN 1 ELSE 0 END) as twoStar"),
        db.raw("SUM(CASE WHEN r.rating = 3 THEN 1 ELSE 0 END) as threeStar"),
        db.raw("SUM(CASE WHEN r.rating = 4 THEN 1 ELSE 0 END) as fourStar"),
        db.raw("SUM(CASE WHEN r.rating = 5 THEN 1 ELSE 0 END) as fiveStar")
      )
      .groupBy("b.airport")
      .orderBy("average", "desc");

    return grouped.map((item) => ({
      airport: item.airport || "Unknown",
      total: Number(item.total || 0),
      average: Number((Number(item.average || 0)).toFixed(2)),
      stars: {
        1: Number(item.oneStar || 0),
        2: Number(item.twoStar || 0),
        3: Number(item.threeStar || 0),
        4: Number(item.fourStar || 0),
        5: Number(item.fiveStar || 0)
      }
    }));
  }
};
