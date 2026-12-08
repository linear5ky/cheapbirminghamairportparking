import { StatusCodes } from "http-status-codes";
import { reportService } from "../services/reportService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { staffScope } from "../utils/staffScope.js";

export const reportController = {
  bookings: asyncHandler(async (req, res) => {
    const data = await reportService.bookings(req.query, staffScope(req.user));
    res.status(StatusCodes.OK).json({ success: true, ...data });
  }),

  performance: asyncHandler(async (req, res) => {
    const data = await reportService.performance(req.query, staffScope(req.user));
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  refunds: asyncHandler(async (req, res) => {
    const data = await reportService.refunds(req.query, staffScope(req.user));
    res.status(StatusCodes.OK).json({ success: true, ...data });
  }),

  departureReturn: asyncHandler(async (req, res) => {
    const data = await reportService.departureReturn(req.query, staffScope(req.user));
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  passengerVolume: asyncHandler(async (req, res) => {
    const data = await reportService.passengerVolume(req.query, staffScope(req.user));
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  performanceByAirport: asyncHandler(async (req, res) => {
    const data = await reportService.performanceByAirport(req.query, staffScope(req.user));
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  promotions: asyncHandler(async (req, res) => {
    const data = await reportService.promotionReport(req.validated.query, staffScope(req.user));
    res.status(StatusCodes.OK).json({ success: true, ...data });
  })
};
