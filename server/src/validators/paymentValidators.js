import { z } from "zod";
import { createBookingSchema } from "./bookingValidators.js";

/** `GET /payments/config?websiteId=` — optional site for per-domain Stripe publishable key. */
export const paymentConfigQuerySchema = z.object({
  body: z.object({}).optional(),
  params: z.object({}).optional(),
  query: z.object({
    websiteId: z.preprocess(
      (v) => (v === "" || v == null || v === undefined ? undefined : v),
      z.coerce.number().int().positive().optional()
    )
  })
});

export const stripeIntentSchema = createBookingSchema;

export const stripeConfirmReturnQuerySchema = z.object({
  body: z.object({}).optional(),
  params: z.object({}).optional(),
  query: z.object({
    paymentIntentId: z.string().regex(/^pi_/),
    websiteId: z.preprocess(
      (v) => (v === "" || v == null || v === undefined ? undefined : v),
      z.coerce.number().int().positive().optional()
    )
  })
});

export const squareChargeSchema = z.object({
  body: createBookingSchema.shape.body.extend({
    sourceId: z.string().min(1)
  }),
  params: z.object({}).optional(),
  query: z.object({}).optional()
});
