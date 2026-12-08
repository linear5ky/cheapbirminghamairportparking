import { StatusCodes } from "http-status-codes";
import { reviewService } from "../services/reviewService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { staffScope } from "../utils/staffScope.js";

export const reviewController = {
  publicList: asyncHandler(async (req, res) => {
    const data = await reviewService.listPublic(req.validated.query.code);
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  add: asyncHandler(async (req, res) => {
    const data = await reviewService.add(req.validated.body);
    res.status(StatusCodes.CREATED).json({ success: true, data });
  }),

  adminList: asyncHandler(async (req, res) => {
    const data = await reviewService.adminList(req.query, staffScope(req.user));
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  updateStatus: asyncHandler(async (req, res) => {
    const data = await reviewService.updateStatus(req.params.id, req.validated.body.status, staffScope(req.user));
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  stats: asyncHandler(async (req, res) => {
    const data = await reviewService.stats(staffScope(req.user));
    res.status(StatusCodes.OK).json({ success: true, data });
  })
};
