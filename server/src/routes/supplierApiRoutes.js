import { Router } from "express";
import { supplierApiController } from "../controllers/supplierApiController.js";
import { authenticateSupplierAccessToken } from "../middleware/supplierAccessTokenMiddleware.js";
import { validateRequest } from "../middleware/validateRequest.js";
import {
  supplierCreateBookingSchema,
  supplierQuotedProductsQuerySchema,
  supplierUpdateBookingSchema
} from "../validators/supplierApiValidators.js";

const router = Router();

router.use(authenticateSupplierAccessToken);

router.get(
  "/quoted-products",
  validateRequest(supplierQuotedProductsQuerySchema),
  supplierApiController.quotedProducts
);

router.post("/bookings", validateRequest(supplierCreateBookingSchema), supplierApiController.createBooking);

router.patch(
  "/bookings/:reference",
  validateRequest(supplierUpdateBookingSchema),
  supplierApiController.updateBooking
);

export default router;
