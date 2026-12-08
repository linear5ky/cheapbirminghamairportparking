import { StatusCodes } from "http-status-codes";
import { mernBookingStatusToLegacy } from "../db/legacyMaps.js";
import { getKnex } from "../db/knex.js";
import { T } from "../db/tables.js";
import { Product } from "../models/Product.js";
import { AppError } from "../utils/AppError.js";
import { bookingService } from "./bookingService.js";

function supplierDefaultRef(airport) {
  const a = String(airport || "X")
    .trim()
    .toUpperCase()
    .slice(0, 8);
  return `SUP-${a}-${Date.now().toString(36).toUpperCase()}`;
}

async function assertBookingOwnedBySupplier(reference, supplierCode) {
  const db = getKnex();
  const ref = String(reference || "").trim();
  const row = await db(T.bookings).where({ reference: ref }).first();
  if (!row) {
    throw new AppError("Booking not found", StatusCodes.NOT_FOUND);
  }
  if (!row.product_id) {
    throw new AppError("Booking has no product", StatusCodes.BAD_REQUEST);
  }
  const prod = await db(T.products).where({ id: row.product_id }).first();
  const parent = String(prod?.parent || "")
    .trim()
    .toUpperCase();
  if (parent !== supplierCode) {
    throw new AppError("You may only access bookings for your own products", StatusCodes.FORBIDDEN);
  }
  return row;
}

export const supplierBookingApiService = {
  /**
   * @param {{ code: string }} supplier
   * @param {import("zod").infer<typeof import("../validators/supplierApiValidators.js").supplierCreateBookingBodySchema>} body
   */
  async createBooking(supplier, body) {
    const code = String(body.productCode || "").trim();
    const productRow = await Product.findOne({ code, status: "active" }).lean();
    if (!productRow) {
      throw new AppError("Unknown or inactive product code", StatusCodes.BAD_REQUEST);
    }
    const sup = String(productRow.supplierCode || "")
      .trim()
      .toUpperCase();
    if (sup !== supplier.code) {
      throw new AppError("Product is not linked to your supplier account", StatusCodes.FORBIDDEN);
    }

    const airport = String(body.airport || productRow.airport || "").trim();
  const notes = body.notes?.trim() || undefined;

    const customerName = [body.firstName, body.surname].filter(Boolean).join(" ").trim();
    const bookingRef = body.bookingReference?.trim() || supplierDefaultRef(airport);
    /** Stored in `tbl_booking.source` (legacy used website domain here). */
    const source = body.website?.trim() || `supplier:${supplier.code}`;

    let booking;
    try {
      booking = await bookingService.create(
        {
          customerName,
          email: body.email,
          phone: body.contactNumber,
          vehicleReg: body.vehicleReg,
          vehicleMake: body.vehicleMake,
          vehicleModel: body.vehicleModel,
          vehicleColour: body.vehicleColour?.trim(),
          departureTerminal: body.departureTerminal?.trim(),
          returnTerminal: body.returnTerminal?.trim(),
          departureFlightNumber: body.departureFlightNumber?.trim(),
          returnFlightNumber: body.returnFlightNumber?.trim(),
          departureAt: body.departureAt,
          returnAt: body.returnAt,
          passengers: body.passengers ?? 1,
          productId: String(productRow._id),
          promoCode: body.promoCode?.trim() || undefined,
          source,
          notes
        },
        {
          bookingRefOverride: bookingRef,
          supplierPriceOverride:
            body.price != null && Number.isFinite(Number(body.price)) ? Number(body.price) : undefined,
          paymentProvider: "none",
          initialStatus: "completed",
          skipConfirmationEmail: true,
          thirdPartyRec: true
        }
      );
    } catch (err) {
      if (err?.code === "ER_DUP_ENTRY" || Number(err?.errno) === 1062) {
        throw new AppError("Booking reference already in use", StatusCodes.CONFLICT);
      }
      throw err;
    }

    const b = booking.toObject ? booking.toObject() : booking;
    return {
      bookingRef: b.bookingRef,
      id: b._id,
      totalPrice: b.totalPrice,
      departureAt: b.departureAt,
      returnAt: b.returnAt
    };
  },

  /**
   * @param {{ code: string }} supplier
   * @param {string} reference
   * @param {Record<string, unknown>} body
   */
  async updateBooking(supplier, reference, body) {
    await assertBookingOwnedBySupplier(reference, supplier.code);
    const db = getKnex();
    const ref = String(reference).trim();

    const patch = {};

    if (body.price != null && Number.isFinite(Number(body.price))) {
      patch.price = Number(body.price);
    }
    if (body.firstName != null) patch.firstName = String(body.firstName).trim();
    if (body.surname != null) patch.surname = String(body.surname).trim();
    if (body.email != null) patch.email = String(body.email).toLowerCase().trim();
    if (body.contactNumber != null) patch.contactNumber = String(body.contactNumber).trim();
    if (body.vehicleReg != null) patch.carReg = String(body.vehicleReg).trim();
    if (body.vehicleMake != null) patch.carMake = String(body.vehicleMake).trim();
    if (body.vehicleModel != null) patch.carModel = String(body.vehicleModel).trim();
    if (body.promoCode != null) patch.promocode = String(body.promoCode).trim();
    if (body.website != null) patch.source = String(body.website).trim();
    if (body.passengers != null) patch.passenger = Number(body.passengers);
    if (body.departureAt != null) patch.depart_at = new Date(body.departureAt);
    if (body.returnAt != null) patch.return_at = new Date(body.returnAt);
    if (body.status != null) {
      patch.status = mernBookingStatusToLegacy(String(body.status));
    }

    if (body.departureTerminal != null) {
      patch.OutTerminal = String(body.departureTerminal).trim().slice(0, 120);
    }
    if (body.returnTerminal != null) {
      patch.RetTerminal = String(body.returnTerminal).trim().slice(0, 120);
    }
    if (body.departureFlightNumber != null) {
      patch.OutFltNo = String(body.departureFlightNumber).trim().slice(0, 10);
    }
    if (body.returnFlightNumber != null) {
      patch.InFltNo = String(body.returnFlightNumber).trim().slice(0, 10);
    }
    if (body.vehicleColour != null) {
      patch.carColour = String(body.vehicleColour).trim().slice(0, 50);
    }
    if (body.notes != null) {
      patch.note_desc = String(body.notes).trim().slice(0, 16000);
    }

    if (Object.keys(patch).length === 0) {
      throw new AppError("No valid fields to update", StatusCodes.BAD_REQUEST);
    }

    await db(T.bookings).where({ reference: ref }).update(patch);
    const fresh = await db(T.bookings).where({ reference: ref }).first();
    return {
      bookingRef: fresh.reference,
      id: String(fresh.id),
      price: Number(fresh.price) || 0,
      depart_at: fresh.depart_at,
      return_at: fresh.return_at
    };
  },

  async quotedProducts(supplier, query) {
    return bookingService.adminQuotedProducts({
      supplierCode: supplier.code,
      departureAt: query.departureAt,
      returnAt: query.returnAt,
      websiteId: query.websiteId
    });
  }
};
