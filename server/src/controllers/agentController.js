import { StatusCodes } from "http-status-codes";
import { agentService } from "../services/agentService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const agentController = {
  list: asyncHandler(async (req, res) => {
    const { page, limit, search } = req.validated.query;
    const result = await agentService.list({
      page: page ?? 1,
      limit: limit ?? 50,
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
    const data = await agentService.getById(req.validated.params.id);
    if (!data) {
      return res.status(StatusCodes.NOT_FOUND).json({ success: false, message: "Agent not found." });
    }
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  create: asyncHandler(async (req, res) => {
    const data = await agentService.create(req.validated.body);
    res.status(StatusCodes.CREATED).json({ success: true, data });
  }),

  update: asyncHandler(async (req, res) => {
    const data = await agentService.updateById(req.validated.params.id, req.validated.body);
    if (!data) {
      return res.status(StatusCodes.NOT_FOUND).json({ success: false, message: "Agent not found." });
    }
    res.status(StatusCodes.OK).json({ success: true, data });
  }),

  remove: asyncHandler(async (req, res) => {
    const data = await agentService.deleteById(req.validated.params.id);
    if (!data) {
      return res.status(StatusCodes.NOT_FOUND).json({ success: false, message: "Agent not found." });
    }
    res.status(StatusCodes.OK).json({ success: true, message: "Agent deleted" });
  })
};
