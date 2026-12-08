import { StatusCodes } from "http-status-codes";
import { Booking } from "../models/Booking.js";
import { BookingAccount } from "../models/BookingAccount.js";
import { Invoice } from "../models/Invoice.js";
import { AppError } from "../utils/AppError.js";
import { env } from "../config/env.js";

const createDateRange = (fromDate, toDate, field = "departureAt") => ({
  [field]: {
    $gte: new Date(fromDate),
    $lte: new Date(toDate)
  }
});

const computeTotals = (lines) => {
  const qty = lines.length;
  // Decimal columns come back from MySQL as strings, so convert before adding.
  const add = (field) => lines.reduce((sum, row) => sum + (Number(row[field]) || 0), 0);
  const bookingTotal = add("totalPrice");
  const refundsTotal = add("refundAmount");
  const googleCostTotal = add("googleCost");
  // The per-booking fee is the public booking fee (PUBLIC_BOOKING_FEE_AMOUNT).
  const feeTotal = Number((qty * Number(env.publicBookingFeeAmount || 0)).toFixed(2));
  const payable = bookingTotal - refundsTotal - googleCostTotal - feeTotal;
  return {
    qty,
    bookingTotal: Number(bookingTotal.toFixed(2)),
    refundsTotal: Number(refundsTotal.toFixed(2)),
    googleCostTotal: Number(googleCostTotal.toFixed(2)),
    feeTotal: Number(feeTotal.toFixed(2)),
    payable: Number(payable.toFixed(2))
  };
};

export const invoiceService = {
  async generate(payload, userId) {
    const query = {
      ...createDateRange(payload.fromDate, payload.toDate),
      ...(payload.airport?.trim()
        ? {
            airport: new RegExp(payload.airport.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")
          }
        : {})
    };

    if (payload.statuses?.length) {
      query.status = { $in: payload.statuses };
    }

    const bookings = await Booking.find(query).populate("product", "name");
    if (!bookings.length) {
      throw new AppError("No bookings found in selected period", StatusCodes.BAD_REQUEST);
    }

    const lines = bookings.map((booking) => ({
      booking: booking._id,
      bookingRef: booking.bookingRef,
      productName: booking.product?.name || "",
      source: booking.source,
      status: booking.status,
      totalPrice: booking.totalPrice,
      googleCost: booking.googleCost || 0,
      refundAmount: booking.status === "refunded" ? booking.totalPrice : 0
    }));

    const invoice = await Invoice.create({
      invoiceType: payload.invoiceType,
      airport: payload.airport || "",
      operatorName: payload.operatorName || "",
      fromDate: payload.fromDate,
      toDate: payload.toDate,
      generatedBy: userId,
      lines,
      totals: computeTotals(lines),
      notes: payload.notes || ""
    });

    return invoice;
  },

  async list(filters) {
    const q = {};
    if (filters.invoiceType) q.invoiceType = filters.invoiceType;
    if (filters.airport?.trim()) {
      q.airport = new RegExp(filters.airport.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    }
    if (filters.fromDate || filters.toDate) {
      q.createdAt = {};
      if (filters.fromDate) q.createdAt.$gte = new Date(filters.fromDate);
      if (filters.toDate) q.createdAt.$lte = new Date(filters.toDate);
    }

    return Invoice.find(q)
      .populate("generatedBy", "firstName lastName email")
      .sort({ createdAt: -1 })
      .limit(100);
  },

  async getById(id) {
    const invoice = await Invoice.findById(id).populate("generatedBy", "firstName lastName email");
    if (!invoice) {
      throw new AppError("Invoice not found", StatusCodes.NOT_FOUND);
    }
    return invoice;
  },

  async saveAccount(payload) {
    const account = await BookingAccount.findOneAndUpdate(
      { airport: payload.airport, fromDate: payload.fromDate, toDate: payload.toDate },
      payload,
      { upsert: true, new: true }
    );

    const bookings = await Booking.find(createDateRange(payload.fromDate, payload.toDate));
    if (bookings.length > 0 && payload.googleCost > 0) {
      const perBookingCost = Number((payload.googleCost / bookings.length).toFixed(2));
      await Booking.updateMany(
        { _id: { $in: bookings.map((item) => item._id) } },
        { $set: { googleCost: perBookingCost } }
      );
    }

    return account;
  },

  async listAccounts() {
    return BookingAccount.find().sort({ createdAt: -1 }).limit(100);
  }
};
