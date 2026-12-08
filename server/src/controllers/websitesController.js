import { StatusCodes } from "http-status-codes";
import { auditService } from "../services/auditService.js";
import { websiteService } from "../services/websiteService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const websitesController = {
  list: asyncHandler(async (req, res) => {
    const { page, limit, search } = req.validated.query;
    const result = await websiteService.list({
      page: page ?? 1,
      limit: limit ?? 10,
      search: search ?? ""
    });
    res.status(StatusCodes.OK).json({
      success: true,
      data: result.items,
      total: result.total,
      page: result.page,
      limit: result.limit
    });
  }),

  getById: asyncHandler(async (req, res) => {
    const data = await websiteService.getById(req.validated.params.id);
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  create: asyncHandler(async (req, res) => {
    const data = await websiteService.create(req.validated.body);
    await auditService.logFromRequest(req, {
      action: "website.create",
      resource: "website",
      resourceId: String(data.id),
      metadata: { domain: data.domain, webName: data.webName }
    });
    res.status(StatusCodes.CREATED).json({ success: true, data });
  }),

  update: asyncHandler(async (req, res) => {
    const { id } = req.validated.params;
    const data = await websiteService.update(id, req.validated.body);
    await auditService.logFromRequest(req, {
      action: "website.update",
      resource: "website",
      resourceId: String(id),
      metadata: { domain: data.domain }
    });
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  remove: asyncHandler(async (req, res) => {
    const { id } = req.validated.params;
    await websiteService.remove(id);
    await auditService.logFromRequest(req, {
      action: "website.delete",
      resource: "website",
      resourceId: String(id)
    });
    res.status(StatusCodes.OK).json({ success: true, message: "Website deleted" });
  }),

  /** POST multipart field `file` — stores image on disk, returns filename for `logo` / `reviews`. */
  uploadAsset: asyncHandler(async (req, res) => {
    if (!req.file?.filename) {
      res.status(StatusCodes.BAD_REQUEST).json({ success: false, message: "No image file uploaded" });
      return;
    }
    const { filename } = req.file;
    if (filename.length > 255) {
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({ success: false, message: "Stored filename too long" });
      return;
    }
    await auditService.logFromRequest(req, {
      action: "website.upload_asset",
      resource: "website",
      resourceId: "upload",
      metadata: { filename }
    });
    res.status(StatusCodes.CREATED).json({ success: true, data: { filename } });
  })
};
