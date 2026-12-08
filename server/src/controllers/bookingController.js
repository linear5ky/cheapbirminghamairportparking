import { StatusCodes } from "http-status-codes";
import { auditService } from "../services/auditService.js";
import { bookingService } from "../services/bookingService.js";
import { importBookingsFromCsvBuffer } from "../services/bookingImportService.js";
import { Product } from "../models/Product.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { assertProductInScope, isUnrestricted, staffScope } from "../utils/staffScope.js";

function normalizeOptionalBookingRef(value) {
  if (value == null) return undefined;
  const s = String(value).trim();
  if (!s) return undefined;
  if (s.toLowerCase() === "undefined" || s.toLowerCase() === "null") return undefined;
  return s;
}

/** Supplier logins only see third-party bookings, optionally scoped by `user.airport` (legacy parity). */
function applySupplierScope(user, query) {
  if (!user || user.role !== "supplier") return query;
  const q = { ...query, thirdPartyOnly: "true" };
  const ap = user.airport != null ? String(user.airport).trim() : "";
  if (ap && ap !== "*") {
    q.airport = ap;
  }
  return q;
}

/** Staff logins are limited to their operator/airport; suppliers use `applySupplierScope` instead. */
const scopeFor = (user) => (user?.role === "supplier" ? null : staffScope(user));

export const bookingController = {
  createAdmin: asyncHandler(async (req, res) => {
    const { bookingRef, supplierPriceOverride, ...body } = req.validated.body;
    const product = await Product.findById(body.productId);
    if (product) assertProductInScope(req.user, product.toObject ? product.toObject() : product);
    const booking = await bookingService.create(
      { ...body, source: "admin" },
      {
        bookingRefOverride: normalizeOptionalBookingRef(bookingRef),
        supplierPriceOverride: supplierPriceOverride != null ? Number(supplierPriceOverride) : undefined,
        paymentProvider: "none"
      }
    );
    await auditService.logFromRequest(req, {
      action: "booking.admin.create",
      resource: "booking",
      resourceId: booking._id,
      metadata: { bookingRef: booking.bookingRef }
    });
    res.status(StatusCodes.CREATED).json({ success: true, data: booking });
  }),

  importCsv: asyncHandler(async (req, res) => {
    // Imported rows can name any product or operator, so only unrestricted admins may import.
    if (!isUnrestricted(staffScope(req.user)) || req.user?.role !== "admin") {
      throw new AppError("Only admins without an operator or airport limit can import bookings", StatusCodes.FORBIDDEN);
    }
    if (!req.file?.buffer) {
      throw new AppError("CSV file is required (field name: file)", StatusCodes.BAD_REQUEST);
    }
    const data = await importBookingsFromCsvBuffer(req.file.buffer);
    await auditService.logFromRequest(req, {
      action: "booking.csv.import",
      resource: "booking",
      resourceId: "",
      metadata: {
        created: data.createdCount,
        failed: data.errorCount,
        totalRows: data.totalRows
      }
    });
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  list: asyncHandler(async (req, res) => {
    const result = await bookingService.list(
      applySupplierScope(req.user, req.validated.query),
      scopeFor(req.user)
    );
    res.status(StatusCodes.OK).json({
      success: true,
      data: result.items,
      total: result.total,
      page: result.page,
      limit: result.limit
    });
  }),

  updateStatus: asyncHandler(async (req, res) => {
    const data = await bookingService.updateStatus(req.params.id, req.validated.body, req.user);
    await auditService.logFromRequest(req, {
      action: "booking.status.update",
      resource: "booking",
      resourceId: data._id,
      metadata: {
        status: data.status,
        paymentStatus: data.paymentStatus
      }
    });
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  metrics: asyncHandler(async (req, res) => {
    const data = await bookingService.metrics(applySupplierScope(req.user, req.query), scopeFor(req.user));
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  adminSupplierCodes: asyncHandler(async (_req, res) => {
    const data = await bookingService.listDistinctSupplierCodes();
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  adminAirportWebsites: asyncHandler(async (req, res) => {
    const data = await bookingService.adminAirportWebsites(req.validated.query.airport);
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  adminQuotedProducts: asyncHandler(async (req, res) => {
    const data = await bookingService.adminQuotedProducts(req.validated.query);
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  getById: asyncHandler(async (req, res) => {
    const data = await bookingService.getByIdForRequest(req.params.id, req.user);
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  patch: asyncHandler(async (req, res) => {
    const data = await bookingService.patchForStaff(req.params.id, req.user, req.validated.body);
    await auditService.logFromRequest(req, {
      action: "booking.patch",
      resource: "booking",
      resourceId: String(req.params.id),
      metadata: { keys: Object.keys(req.validated.body) }
    });
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  resendConfirmation: asyncHandler(async (req, res) => {
    const data = await bookingService.resendConfirmationForStaff(req.params.id, req.user);
    await auditService.logFromRequest(req, {
      action: "booking.resend_confirmation",
      resource: "booking",
      resourceId: String(req.params.id),
      metadata: { skipped: data?.skipped === true }
    });
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  exportPdf: asyncHandler(async (req, res) => {
    await bookingService.streamPdfForRequest(req.params.id, req.user, res);
  }),

  moveOptions: asyncHandler(async (req, res) => {
    const data = await bookingService.listMoveCandidates(req.params.id, req.user);
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  moveBooking: asyncHandler(async (req, res) => {
    const data = await bookingService.moveBooking(req.params.id, req.user, req.validated.body);
    await auditService.logFromRequest(req, {
      action: "booking.move",
      resource: "booking",
      resourceId: String(req.params.id),
      metadata: { productId: req.validated.body.productId }
    });
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  sendBookingSms: asyncHandler(async (req, res) => {
    const data = await bookingService.sendBookingSmsForStaff(
      req.params.id,
      req.user,
      req.validated.body?.message
    );
    await auditService.logFromRequest(req, {
      action: "booking.sms",
      resource: "booking",
      resourceId: String(req.params.id),
      metadata: { skipped: data?.skipped === true }
    });
    res.status(StatusCodes.OK).json({ success: true, data });
  })
};
