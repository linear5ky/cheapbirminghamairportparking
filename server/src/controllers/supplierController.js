import { StatusCodes } from "http-status-codes";
import { hasEveryPermission } from "../config/permissions.js";
import { auditService } from "../services/auditService.js";
import { supplierService } from "../services/supplierService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const supplierController = {
  list: asyncHandler(async (req, res) => {
    const { page, limit, search } = req.validated.query;
    const result = await supplierService.list({
      page: page ?? 1,
      limit: limit ?? 20,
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
    const includeToken = hasEveryPermission(req.user, "suppliers:write");
    const data = await supplierService.getById(req.validated.params.id, { includeToken });
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  create: asyncHandler(async (req, res) => {
    const { supplier, plaintextAccessToken } = await supplierService.create(req.validated.body);
    await auditService.logFromRequest(req, {
      action: "supplier.create",
      resource: "supplier",
      resourceId: supplier._id,
      metadata: { code: supplier.code }
    });
    res.status(StatusCodes.CREATED).json({
      success: true,
      data: supplier,
      plaintextAccessToken,
      message: "Save the API token now; it will not be shown again in lists."
    });
  }),

  update: asyncHandler(async (req, res) => {
    const data = await supplierService.update(req.validated.params.id, req.validated.body);
    await auditService.logFromRequest(req, {
      action: "supplier.update",
      resource: "supplier",
      resourceId: data._id,
      metadata: { code: data.code }
    });
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  remove: asyncHandler(async (req, res) => {
    await supplierService.remove(req.validated.params.id);
    await auditService.logFromRequest(req, {
      action: "supplier.delete",
      resource: "supplier",
      resourceId: req.validated.params.id
    });
    res.status(StatusCodes.OK).json({ success: true, message: "Supplier deleted" });
  }),

  regenerateToken: asyncHandler(async (req, res) => {
    const { plaintextAccessToken } = await supplierService.regenerateAccessToken(req.validated.params.id);
    await auditService.logFromRequest(req, {
      action: "supplier.token.regenerate",
      resource: "supplier",
      resourceId: req.validated.params.id
    });
    res.status(StatusCodes.OK).json({
      success: true,
      plaintextAccessToken,
      message: "New token issued. Copy it now; previous token no longer works."
    });
  })
};
