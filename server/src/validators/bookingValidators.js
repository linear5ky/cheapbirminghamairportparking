import { randomUUID } from "crypto";
import { z } from "zod";

/** Shared body for public POST /bookings and admin POST /bookings/admin */
export const bookingCreateBodySchema = z.object({
  customerName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional(),
  vehicleReg: z.string().min(2),
  vehicleMake: z.string().optional(),
  vehicleModel: z.string().optional(),
  vehicleColour: z.string().max(50).optional(),
  departureTerminal: z.string().max(120).optional(),
  returnTerminal: z.string().max(120).optional(),
  departureFlightNumber: z.string().max(10).optional(),
  returnFlightNumber: z.string().max(10).optional(),
  /** Legacy combined fields; prefer terminal + flight columns above. */
  flightDeparture: z.string().max(500).optional(),
  flightReturn: z.string().max(500).optional(),
  departureAt: z.string().datetime(),
  returnAt: z.string().datetime(),
  passengers: z.number().int().min(1).max(12).default(1),
  productId: z.string(),
  /** Optional; if valid and in date range, discount is applied server-side. */
  promoCode: z.string().max(48).optional(),
  /** Product add-on subdocument ids (from `GET /products/:id` or quote). */
  addonIds: z.array(z.string().min(1)).max(24).optional(),
  source: z.enum(["website", "admin", "agent", "supplier"]).default("website"),
  notes: z.string().optional(),
  /** Public site `tbl_websites.id` — card payments use that row’s Stripe keys when set (else server `STRIPE_*`). */
  websiteId: z.preprocess(
    (v) => (v === "" || v == null || v === undefined ? undefined : v),
    z.coerce.number().int().positive().optional()
  )
});

export const createBookingSchema = z.object({
  body: bookingCreateBodySchema,
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

const placeholderEmail = () => `import-${randomUUID()}@bookings.local`;

/** Legacy admin `Booking::create_booking3` trims optional terminals; HTML maxlength was 2. */
const trimEmptyToUndefined = (v) => {
  if (v === null || v === undefined) return undefined;
  const s = String(v).trim();
  return s === "" ? undefined : s;
};

export const adminCreateBookingBodySchema = bookingCreateBodySchema
  .omit({
    email: true,
    source: true,
    passengers: true,
    vehicleReg: true,
    vehicleMake: true,
    vehicleModel: true,
    vehicleColour: true,
    departureTerminal: true,
    returnTerminal: true,
    phone: true,
    departureFlightNumber: true,
    returnFlightNumber: true,
    notes: true
  })
  .extend({
    /** Legacy `carReg` rule is `required` only (any non-empty string). */
    vehicleReg: z.string().trim().min(1).max(32),
    /** Legacy `passenger` is not validated; blank defaults to 1 (HTML was optional). */
    passengers: z.preprocess(
      (v) => (v === "" || v == null || v === undefined ? 1 : v),
      z.coerce.number().int().min(1).max(12)
    ),
    email: z.preprocess(
      (v) => {
        const s = typeof v === "string" ? v.trim() : "";
        if (!s) return placeholderEmail();
        return s;
      },
      z.string().email().max(120)
    ),
    /** Legacy accepts any non-empty custom reference; empty generates server-side ref. */
    bookingRef: z.preprocess(trimEmptyToUndefined, z.string().min(1).max(64).optional()),
    supplierPriceOverride: z.preprocess(
      (v) => (v === "" || v === null || v === undefined ? undefined : v),
      z.coerce.number().positive().optional()
    ),
    /** Legacy validation rules: car make / model / colour required on admin create. */
    vehicleMake: z.string().trim().min(1).max(120),
    vehicleModel: z.string().trim().min(1).max(120),
    vehicleColour: z.string().trim().min(1).max(50),
    departureTerminal: z.preprocess(trimEmptyToUndefined, z.string().max(2).optional()),
    returnTerminal: z.preprocess(trimEmptyToUndefined, z.string().max(2).optional()),
    /** Legacy `contactNumber` is optional; `tbl_booking.contactNumber` is VARCHAR(40). */
    phone: z.preprocess(trimEmptyToUndefined, z.string().max(40).optional()),
    /** Legacy flight fields are optional; form maxlength 10. */
    departureFlightNumber: z.preprocess(trimEmptyToUndefined, z.string().max(10).optional()),
    returnFlightNumber: z.preprocess(trimEmptyToUndefined, z.string().max(10).optional()),
    /** Optional admin notes; `note_desc` column is longtext in practice, cap for safety. */
    notes: z.preprocess(trimEmptyToUndefined, z.string().max(16000).optional())
  });

export const adminCreateBookingSchema = z.object({
  body: adminCreateBookingBodySchema,
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

export const updateBookingStatusSchema = z.object({
  body: z.object({
    status: z.enum(["new", "confirmed", "cancelled", "no_show", "refunded", "completed"]),
    paymentStatus: z.enum(["pending", "paid", "failed", "refunded"]).optional()
  }),
  params: z.object({
    id: z.string()
  }),
  query: z.object({}).optional()
});

/** GET /bookings — admin list with optional report-style filters */
export const listBookingsQuerySchema = z.object({
  body: z.object({}).optional(),
  params: z.object({}).optional(),
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    bookingRef: z.string().max(120).optional(),
    reference: z.string().max(120).optional(),
    surname: z.string().max(120).optional(),
    vehicleReg: z.string().max(32).optional(),
    email: z.string().max(120).optional(),
    phone: z.string().max(40).optional(),
    contactNumber: z.string().max(40).optional(),
    status: z.string().max(32).optional(),
    airport: z.string().max(32).optional(),
    website: z.string().max(200).optional(),
    source: z.string().max(200).optional(),
    dateFrom: z.string().max(32).optional(),
    dateTo: z.string().max(32).optional(),
    dateField: z
      .enum(["booking", "departure", "return", "booking_at", "departure_at", "return_at"])
      .optional(),
    filterDate: z
      .enum(["booking", "departure", "return", "booking_at", "departure_at", "return_at"])
      .optional(),
    q: z.string().max(200).optional(),
    search: z.string().max(200).optional(),
    /** When true, only supplier/channel bookings (legacy `third_party_rec = 1` or MERN supplier source). */
    thirdPartyOnly: z.enum(["true", "false"]).optional()
  })
});

export const adminSupplierCodesSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

/** GET /bookings/admin/airport-websites — legacy `get_airport_websites` */
export const adminAirportWebsitesSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({}).optional(),
  query: z.object({
    airport: z.string().min(1).max(64).trim()
  })
});

export const adminQuotedProductsSchema = z.object({
  body: z.object({}).optional(),
  params: z.object({}).optional(),
  query: z.object({
    supplierCode: z.string().min(1).max(32).trim(),
    departureAt: z.string().datetime(),
    returnAt: z.string().datetime(),
    /** Legacy agent value: numeric website id, domain, agent code, or omitted / `*` for no exclusive filter. */
    websiteId: z.preprocess(
      (v) => (v === "" || v == null || v === "*" ? undefined : String(v)),
      z.string().min(1).max(200).optional()
    )
  })
});

const numericBookingId = z.string().regex(/^\d+$/, "Invalid booking id");

/** GET /bookings/:id, GET /bookings/:id/pdf, POST /bookings/:id/resend-confirmation */
export const bookingIdParamsSchema = z.object({
  params: z.object({ id: numericBookingId }),
  query: z.object({}).optional(),
  body: z.object({}).optional()
});

/** PATCH /bookings/:id — notes, status, payment, amend fields (legacy `edit_booking`) */
export const patchBookingSchema = z.object({
  params: z.object({ id: numericBookingId }),
  query: z.object({}).optional(),
  body: z
    .object({
      notes: z.string().max(16000).optional(),
      status: z.enum(["new", "confirmed", "completed", "cancelled", "no_show", "refunded"]).optional(),
      paymentStatus: z.enum(["pending", "paid", "failed", "refunded"]).optional(),
      cancellationReason: z.string().max(2000).optional(),
      cancellationFee: z.union([z.string(), z.number()]).optional(),
      showStatus: z.boolean().optional(),
      bookingRef: z.string().min(1).max(64).optional(),
      customerName: z.string().min(2).max(200).optional(),
      firstName: z.string().max(100).optional(),
      surname: z.string().max(100).optional(),
      email: z.string().email().max(120).optional(),
      phone: z.string().max(40).optional(),
      vehicleReg: z.string().max(32).optional(),
      vehicleMake: z.string().max(80).optional(),
      vehicleModel: z.string().max(80).optional(),
      vehicleColour: z.string().max(50).optional(),
      departureTerminal: z.string().max(120).optional(),
      returnTerminal: z.string().max(120).optional(),
      departureFlightNumber: z.string().max(10).optional(),
      returnFlightNumber: z.string().max(10).optional(),
      flightDeparture: z.string().max(500).optional(),
      flightReturn: z.string().max(500).optional(),
      departureAt: z.string().datetime().optional(),
      returnAt: z.string().datetime().optional(),
      source: z.string().max(200).optional(),
      totalPrice: z.coerce.number().nonnegative().optional(),
      bookingType: z.string().max(32).optional()
    })
    .refine((o) => Object.keys(o).length > 0, { message: "Provide at least one field to update" })
});

export const moveBookingSchema = z.object({
  params: z.object({ id: numericBookingId }),
  query: z.object({}).optional(),
  body: z.object({
    productId: z.string().regex(/^\d+$/),
    totalPrice: z.coerce.number().nonnegative()
  })
});

export const sendBookingSmsSchema = z.object({
  params: z.object({ id: numericBookingId }),
  query: z.object({}).optional(),
  body: z.object({
    message: z.string().min(1).max(480).optional()
  })
});
