import { StatusCodes } from "http-status-codes";
import { supplierBookingApiService } from "../services/supplierBookingApiService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const supplierApiController = {
  createBooking: asyncHandler(async (req, res) => {
    const data = await supplierBookingApiService.createBooking(req.supplier, req.validated.body);
    res.status(StatusCodes.CREATED).json({ success: true, data });
  }),

  updateBooking: asyncHandler(async (req, res) => {
    const data = await supplierBookingApiService.updateBooking(
      req.supplier,
      req.validated.params.reference,
      req.validated.body
    );
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  quotedProducts: asyncHandler(async (req, res) => {
    const data = await supplierBookingApiService.quotedProducts(req.supplier, req.validated.query);
    res.status(StatusCodes.OK).json({ success: true, data });
  })
};
