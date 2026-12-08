import { Router } from "express";
import { paymentController } from "../controllers/paymentController.js";
import { validateRequest } from "../middleware/validateRequest.js";
import {
  paymentConfigQuerySchema,
  stripeIntentSchema,
  stripeConfirmReturnQuerySchema,
  squareChargeSchema
} from "../validators/paymentValidators.js";
import { paymentLimiter } from "../middleware/rateLimits.js";

const router = Router();

router.get("/config", validateRequest(paymentConfigQuerySchema), paymentController.config);
router.post(
  "/stripe/create-intent",
  paymentLimiter,
  validateRequest(stripeIntentSchema),
  paymentController.createStripeIntent
);
router.get(
  "/stripe/confirm-return",
  validateRequest(stripeConfirmReturnQuerySchema),
  paymentController.confirmStripeReturn
);
router.post("/square/charge", paymentLimiter, validateRequest(squareChargeSchema), paymentController.squareCharge);

export default router;
