import { StatusCodes } from "http-status-codes";
import { auditService } from "../services/auditService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const auditController = {
  list: asyncHandler(async (req, res) => {
    const data = await auditService.list({
      page: req.query.page,
      limit: req.query.limit,
      resource: req.query.resource,
      action: req.query.action
    });
    res.status(StatusCodes.OK).json({ success: true, data });
  })
};
