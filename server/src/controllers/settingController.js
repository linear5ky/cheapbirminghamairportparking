import { StatusCodes } from "http-status-codes";
import { auditService } from "../services/auditService.js";
import { settingService } from "../services/settingService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const settingController = {
  getGlobal: asyncHandler(async (req, res) => {
    const data = await settingService.getGlobal();
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  saveGlobal: asyncHandler(async (req, res) => {
    const data = await settingService.saveGlobal(req.validated.body);
    await auditService.logFromRequest(req, {
      action: "settings.update",
      resource: "settings",
      resourceId: data._id?.toString?.() || "global",
      metadata: { keys: Object.keys(req.validated.body || {}) }
    });
    res.status(StatusCodes.OK).json({ success: true, data });
  })
};
