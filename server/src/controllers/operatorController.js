import { StatusCodes } from "http-status-codes";
import { auditService } from "../services/auditService.js";
import { operatorService } from "../services/operatorService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const operatorController = {
  list: asyncHandler(async (req, res) => {
    const { page, limit, search, activeOnly } = req.validated.query;
    const result = await operatorService.list({
      page: page ?? 1,
      limit: limit ?? 20,
      search: search ?? "",
      activeOnly: activeOnly === "true"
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
    const data = await operatorService.getById(req.validated.params.id);
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  create: asyncHandler(async (req, res) => {
    const data = await operatorService.create(req.validated.body);
    await auditService.logFromRequest(req, {
      action: "operator.create",
      resource: "operator",
      resourceId: data._id,
      metadata: { description: data.description }
    });
    res.status(StatusCodes.CREATED).json({ success: true, data });
  }),

  update: asyncHandler(async (req, res) => {
    const data = await operatorService.update(req.validated.params.id, req.validated.body);
    await auditService.logFromRequest(req, {
      action: "operator.update",
      resource: "operator",
      resourceId: data._id,
      metadata: { description: data.description }
    });
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  remove: asyncHandler(async (req, res) => {
    await operatorService.remove(req.validated.params.id);
    await auditService.logFromRequest(req, {
      action: "operator.delete",
      resource: "operator",
      resourceId: req.validated.params.id
    });
    res.status(StatusCodes.OK).json({ success: true, message: "Operator deleted" });
  })
};
