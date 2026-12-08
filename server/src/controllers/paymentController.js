import { StatusCodes } from "http-status-codes";
import { paymentService } from "../services/paymentService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const paymentController = {
  config: asyncHandler(async (req, res) => {
    const websiteId = req.validated?.query?.websiteId;
    const data = await paymentService.getPublicConfig({ websiteId });
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  createStripeIntent: asyncHandler(async (req, res) => {
    const result = await paymentService.createStripePaymentIntent(req.validated.body);
    const base = {
      bookingId: result.booking._id,
      bookingRef: result.booking.bookingRef,
      totalPrice: result.booking.totalPrice,
      currency: result.booking.currency
    };
    if (result.externalRedirectUrl) {
      res.status(StatusCodes.CREATED).json({
        success: true,
        data: { ...base, externalRedirectUrl: result.externalRedirectUrl }
      });
      return;
    }
    res.status(StatusCodes.CREATED).json({
      success: true,
      data: {
        ...base,
        clientSecret: result.clientSecret,
        publishableKey: result.publishableKey
      }
    });
  }),

  confirmStripeReturn: asyncHandler(async (req, res) => {
    const { paymentIntentId, websiteId } = req.validated.query;
    const data = await paymentService.confirmStripePaymentReturn({ paymentIntentId, websiteId });
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  squareCharge: asyncHandler(async (req, res) => {
    const { sourceId, ...bookingPayload } = req.validated.body;
    const result = await paymentService.createSquarePayment(bookingPayload, sourceId);
    res.status(StatusCodes.CREATED).json({
      success: true,
      data: {
        booking: result.booking,
        squarePayment: result.squarePayment
      }
    });
  })
};
