import { z } from "zod";

/** POST /supplier/v1/bookings — JSON body (replaces legacy GET insert_product_Booking). */
export const supplierCreateBookingBodySchema = z.object({
  productCode: z.string().min(1).max(64).trim(),
  /** If omitted, server generates a reference (legacy: Supp-{airport}-… style prefix). */
  bookingReference: z.string().min(2).max(64).optional(),
  price: z.coerce.number().nonnegative().optional(),
  /** Stored in `tbl_booking.source` (legacy `website`). */
  website: z.string().max(200).optional(),
  airport: z.string().max(64).optional(),
  firstName: z.string().min(1).max(80).trim(),
  surname: z.string().min(1).max(80).trim(),
  email: z.string().email().max(120),
  contactNumber: z.string().min(5).max(40).trim(),
  vehicleReg: z.string().min(2).max(32).trim(),
  vehicleMake: z.string().min(1).max(80).trim(),
  vehicleModel: z.string().min(1).max(80).trim(),
  vehicleColour: z.string().max(40).optional(),
  departureTerminal: z.string().max(80).optional(),
  returnTerminal: z.string().max(80).optional(),
  departureFlightNumber: z.string().max(10).optional(),
  returnFlightNumber: z.string().max(10).optional(),
  departureAt: z.string().datetime(),
  returnAt: z.string().datetime(),
  passengers: z.coerce.number().int().min(1).max(12).optional().default(1),
  promoCode: z.string().max(48).optional(),
  agentId: z.string().max(32).optional(),
  notes: z.string().max(2000).optional()
});

export const supplierCreateBookingSchema = z.object({
  body: supplierCreateBookingBodySchema,
  params: z.object({}).optional(),
  query: z.object({}).optional()
});

/** PATCH /supplier/v1/bookings/:reference */
export const supplierUpdateBookingBodySchema = z
  .object({
    price: z.coerce.number().nonnegative().optional(),
    firstName: z.string().min(1).max(80).optional(),
    surname: z.string().min(1).max(80).optional(),
    email: z.string().email().max(120).optional(),
    contactNumber: z.string().min(5).max(40).optional(),
    vehicleReg: z.string().min(2).max(32).optional(),
    vehicleMake: z.string().max(80).optional(),
    vehicleModel: z.string().max(80).optional(),
    vehicleColour: z.string().max(40).optional(),
    departureTerminal: z.string().max(80).optional(),
    returnTerminal: z.string().max(80).optional(),
    departureFlightNumber: z.string().max(40).optional(),
    returnFlightNumber: z.string().max(40).optional(),
    departureAt: z.string().datetime().optional(),
    returnAt: z.string().datetime().optional(),
    passengers: z.coerce.number().int().min(1).max(12).optional(),
    promoCode: z.string().max(48).optional(),
    website: z.string().max(200).optional(),
    status: z.enum(["new", "confirmed", "completed", "cancelled", "no_show", "refunded"]).optional(),
    notes: z.string().max(2000).optional()
  })
  .refine((o) => Object.keys(o).some((k) => o[k] !== undefined), {
    message: "At least one field is required"
  });

export const supplierUpdateBookingSchema = z.object({
  body: supplierUpdateBookingBodySchema,
  params: z.object({
    reference: z.string().min(1).max(64)
  }),
  query: z.object({}).optional()
});

export const supplierQuotedProductsQuerySchema = z.object({
  body: z.object({}).optional(),
  params: z.object({}).optional(),
  query: z.object({
    departureAt: z.string().datetime(),
    returnAt: z.string().datetime(),
    websiteId: z.preprocess(
      (v) => (v === "" || v == null ? undefined : String(v)),
      z.string().min(1).optional()
    )
  })
});
