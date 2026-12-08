import { Product } from "../models/Product.js";
import { Booking } from "../models/Booking.js";
import { bookingService } from "./bookingService.js";
import { quoteProductStay } from "./productPricingQuoteService.js";
import { clientMessage } from "../utils/AppError.js";

const padTimeDigits = (raw) => {
  const digits = String(raw || "0000").replace(/\D/g, "");
  const s = digits.padStart(4, "0").slice(0, 4);
  return `${s.slice(0, 2)}:${s.slice(2, 4)}`;
};

const combineLegacyDateTime = (dateStr, timeRaw) => {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  const [hh, mm] = padTimeDigits(timeRaw).split(":").map(Number);
  d.setHours(hh || 0, mm || 0, 0, 0);
  return d;
};

export const channelBookingService = {
  async createBooking(query, supplier) {
    const productCode = query.product_code;
    if (!productCode) {
      return { code: 0, error: "Product code is required" };
    }

    const product = await Product.findOne({ code: String(productCode).trim(), status: "active" });
    if (!product) {
      return { code: 0, error: "Product code  is invalid" };
    }
    const sc = (product.supplierCode || "").trim().toUpperCase();
    const sup = (supplier.code || "").trim().toUpperCase();
    if (!sc || sc !== sup) {
      return { code: 0, error: "Product code  is invalid" };
    }

    const required = [
      ["Car_Registration", query.Car_Registration],
      ["Car_Manufacturer", query.Car_Manufacturer],
      ["Car_Model", query.Car_Model],
      ["Car_Colour", query.Car_Colour],
      ["First_Name", query.First_Name],
      ["Surname", query.Surname],
      ["Contact_Number", query.Contact_Number],
      ["Email", query.Email]
    ];
    const missing = required.filter(([, v]) => v == null || String(v).trim() === "").map(([k]) => k);
    if (missing.length) {
      return { code: 0, error: { missing } };
    }

    const dep = combineLegacyDateTime(query.DepartureDate, query.Departuretime);
    const ret = combineLegacyDateTime(query.ReturnDate, query.ReturnTime);
    if (!dep || !ret) {
      return { code: 0, error: "Invalid DepartureDate or ReturnDate" };
    }

    const airport = query.airport || product.airport;
    const ref =
      query.new_reference && String(query.new_reference).trim()
        ? String(query.new_reference).trim()
        : `Supp-${String(airport).replace(/\s+/g, "")}-${Date.now().toString(36)}`;

    const existingRef = await Booking.findOne({ bookingRef: ref });
    if (existingRef) {
      return { code: 0, error: "Reference already exists" };
    }

    const priceRaw = query.price;
    const hasExplicitPrice =
      priceRaw !== undefined && priceRaw !== null && String(priceRaw).trim() !== "" && Number.isFinite(Number(priceRaw));

    const payload = {
      customerName: `${String(query.First_Name).trim()} ${String(query.Surname).trim()}`.trim(),
      email: String(query.Email).trim(),
      phone: String(query.Contact_Number || "").trim(),
      vehicleReg: String(query.Car_Registration).trim(),
      vehicleMake: String(query.Car_Manufacturer).trim(),
      vehicleModel: String(query.Car_Model).trim(),
      flightDeparture: String(query.Departure_Flight_Number || "").trim(),
      flightReturn: String(query.Return_Flight_Number || "").trim(),
      departureAt: dep.toISOString(),
      returnAt: ret.toISOString(),
      passengers: Math.max(1, parseInt(query.passenger, 10) || 1),
      productId: product._id.toString(),
      source: "supplier",
      promoCode: query.promoCode ? String(query.promoCode).trim() : "",
      notes: `Supplier channel. Car colour: ${String(query.Car_Colour || "").trim()}. Out: ${String(query.Departure_Terminal || "").trim()} Ret: ${String(query.Return_Terminal || "").trim()}. Site: ${String(query.website || "").trim()}`
    };

    try {
      const booking = await bookingService.create(payload, {
        paymentProvider: "none",
        bookingRefOverride: ref,
        supplierPriceOverride: hasExplicitPrice ? Number(priceRaw) : undefined,
        initialStatus: "confirmed",
        thirdPartyRec: true
      });
      return {
        code: 1,
        msg: "Data updated successfully",
        ref_id: booking.bookingRef,
        booking_last_inserted_id: String(booking._id)
      };
    } catch (err) {
      return { code: 0, error: clientMessage(err, "not saved") };
    }
  },

  async updateBooking(query, supplier) {
    const reference = query.reference;
    if (!reference) {
      return { code: 0, error: "Reference number is required" };
    }

    // The supplier check below needs the product's supplier code (populate defaults to name only).
    const booking = await Booking.findOne({ bookingRef: String(reference).trim() }).populate(
      "product",
      "name supplierCode"
    );
    if (!booking) {
      return { code: 0, error: "reference is invalid" };
    }

    const sc = (booking.product?.supplierCode || "").trim().toUpperCase();
    const sup = (supplier.code || "").trim().toUpperCase();
    if (!sc || sc !== sup) {
      return { code: 0, error: "Not Authorized" };
    }

    let changed = false;
    if (query.Car_Registration) {
      booking.vehicleReg = String(query.Car_Registration);
      changed = true;
    }
    if (query.Car_Manufacturer) {
      booking.vehicleMake = String(query.Car_Manufacturer);
      changed = true;
    }
    if (query.Car_Model) {
      booking.vehicleModel = String(query.Car_Model);
      changed = true;
    }
    if (query.Departure_Terminal || query.Return_Terminal) {
      const extra = [];
      if (query.Departure_Terminal) extra.push(`Out terminal: ${query.Departure_Terminal}`);
      if (query.Return_Terminal) extra.push(`Ret terminal: ${query.Return_Terminal}`);
      booking.notes = [booking.notes || "", ...extra].filter(Boolean).join("\n");
      changed = true;
    }
    if (query.First_Name || query.Surname) {
      const parts = (booking.customerName || "").split(/\s+/);
      const fn = query.First_Name ? String(query.First_Name).trim() : parts[0] || "";
      const sn = query.Surname ? String(query.Surname).trim() : parts.slice(1).join(" ") || "";
      booking.customerName = `${fn} ${sn}`.trim();
      changed = true;
    }
    if (query.Email) {
      booking.email = String(query.Email).trim().toLowerCase();
      changed = true;
    }
    if (query.Contact_Number) {
      booking.phone = String(query.Contact_Number);
      changed = true;
    }
    if (query.Departure_Flight_Number) {
      booking.flightDeparture = String(query.Departure_Flight_Number);
      changed = true;
    }
    if (query.Return_Flight_Number) {
      booking.flightReturn = String(query.Return_Flight_Number);
      changed = true;
    }
    if (query.passenger) {
      booking.passengers = Math.max(1, parseInt(query.passenger, 10) || 1);
      changed = true;
    }
    if (query.price != null && String(query.price).trim() !== "" && Number.isFinite(Number(query.price))) {
      booking.totalPrice = Number(query.price);
      booking.parkingSubtotal = Number(query.price);
      changed = true;
    }
    const promoRaw = query.promoCode || query.promocode;
    if (promoRaw) {
      booking.promoCode = String(promoRaw).trim().toUpperCase();
      changed = true;
    }

    if (query.DepartureDate) {
      const t = combineLegacyDateTime(query.DepartureDate, query.Departuretime);
      if (t) {
        booking.departureAt = t;
        changed = true;
      }
    }
    const returnDateRaw = query.Returndate || query.ReturnDate;
    if (returnDateRaw) {
      const t = combineLegacyDateTime(returnDateRaw, query.ReturnTime);
      if (t) {
        booking.returnAt = t;
        changed = true;
      }
    }

    if (query.status !== undefined && query.status !== "") {
      const s = String(query.status);
      if (s === "1" || s === "confirmed") booking.status = "confirmed";
      else if (s === "0" || s === "cancelled") booking.status = "cancelled";
      changed = true;
    }

    if (!changed) {
      return { code: 0, error: "No changes were made" };
    }
    await booking.save();
    return { code: 1, msg: "Data updated successfully" };
  },

  async listProductsWithQuotes(query, supplier) {
    const supplierCode = String(query.supplier_code || supplier.code || "").trim().toUpperCase();
    const airport = String(query.airport || "").trim();
    if (!airport) {
      return { code: 0, error: "airport is required" };
    }

    const dep = combineLegacyDateTime(query.DepartureDate, query.Departuretime);
    const ret = combineLegacyDateTime(query.ReturnDate, query.ReturnTime);
    if (!dep || !ret) {
      return { code: 0, error: "DepartureDate, ReturnDate, Departuretime, ReturnTime are required" };
    }

    const products = await Product.find({
      status: "active",
      airport: new RegExp(`^${airport.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
      supplierCode: supplierCode
    }).lean();

    const rows = [];
    for (const p of products) {
      const q = await quoteProductStay(p, { departureAt: dep, returnAt: ret, addonIds: [] });
      rows.push({
        product_code: p.code,
        name: p.name,
        airport: p.airport,
        available: !q.blocked,
        blockedReason: q.blocked ? q.reason : null,
        days: q.days,
        price: q.blocked ? null : q.subtotalBeforePromo,
        pricingMode: q.pricingMode
      });
    }

    return { code: 1, products: rows };
  }
};
