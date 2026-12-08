import { Router } from "express";
import multer from "multer";
import { bookingController } from "../controllers/bookingController.js";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { AppError } from "../utils/AppError.js";
import {
  adminAirportWebsitesSchema,
  adminCreateBookingSchema,
  adminQuotedProductsSchema,
  adminSupplierCodesSchema,
  bookingIdParamsSchema,
  listBookingsQuerySchema,
  moveBookingSchema,
  patchBookingSchema,
  sendBookingSmsSchema,
  updateBookingStatusSchema
} from "../validators/bookingValidators.js";

const router = Router();

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const name = (file.originalname || "").toLowerCase();
    const ok =
      name.endsWith(".csv") ||
      file.mimetype === "text/csv" ||
      file.mimetype === "application/csv" ||
      file.mimetype === "text/plain";
    if (!ok) {
      cb(new AppError("Only .csv files are allowed", 400));
      return;
    }
    cb(null, true);
  }
});

router.get("/", authenticate, validateRequest(listBookingsQuerySchema), bookingController.list);
router.get("/metrics", authenticate, bookingController.metrics);

router.get(
  "/admin/supplier-codes",
  authenticate,
  authorize("admin", "operator"),
  validateRequest(adminSupplierCodesSchema),
  bookingController.adminSupplierCodes
);
router.get(
  "/admin/airport-websites",
  authenticate,
  authorize("admin", "operator"),
  validateRequest(adminAirportWebsitesSchema),
  bookingController.adminAirportWebsites
);
router.get(
  "/admin/quoted-products",
  authenticate,
  authorize("admin", "operator"),
  validateRequest(adminQuotedProductsSchema),
  bookingController.adminQuotedProducts
);

router.post(
  "/admin",
  authenticate,
  authorize("admin", "operator"),
  validateRequest(adminCreateBookingSchema),
  bookingController.createAdmin
);
router.post(
  "/import-csv",
  authenticate,
  authorize("admin", "operator"),
  csvUpload.single("file"),
  bookingController.importCsv
);

// No unauthenticated create: public bookings are only made through /payments, which takes payment first.
router.patch(
  "/:id/status",
  authenticate,
  authorize("admin", "operator"),
  validateRequest(updateBookingStatusSchema),
  bookingController.updateStatus
);

router.get(
  "/:id/move-options",
  authenticate,
  authorize("admin", "operator"),
  validateRequest(bookingIdParamsSchema),
  bookingController.moveOptions
);
router.post(
  "/:id/move",
  authenticate,
  authorize("admin", "operator"),
  validateRequest(moveBookingSchema),
  bookingController.moveBooking
);
router.post(
  "/:id/sms",
  authenticate,
  authorize("admin", "operator"),
  validateRequest(sendBookingSmsSchema),
  bookingController.sendBookingSms
);

router.get(
  "/:id/pdf",
  authenticate,
  validateRequest(bookingIdParamsSchema),
  bookingController.exportPdf
);
router.post(
  "/:id/resend-confirmation",
  authenticate,
  authorize("admin", "operator"),
  validateRequest(bookingIdParamsSchema),
  bookingController.resendConfirmation
);
router.patch(
  "/:id",
  authenticate,
  authorize("admin", "operator"),
  validateRequest(patchBookingSchema),
  bookingController.patch
);
router.get("/:id", authenticate, validateRequest(bookingIdParamsSchema), bookingController.getById);

export default router;
