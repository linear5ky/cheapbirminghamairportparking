import { StatusCodes } from "http-status-codes";
import { getEffectivePermissions } from "../config/permissions.js";
import { auditService } from "../services/auditService.js";
import { userService } from "../services/userService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const toDto = (user) => {
  const u = user.toObject ? user.toObject() : { ...user };
  delete u.password;
  return {
    ...u,
    permissions: getEffectivePermissions(user)
  };
};

export const userController = {
  list: asyncHandler(async (req, res) => {
    const { page, limit, search } = req.validated.query;
    const result = await userService.list({
      page: page ?? 1,
      limit: limit ?? 10,
      search: search ?? ""
    });
    res.status(StatusCodes.OK).json({
      success: true,
      data: result.items.map((u) => toDto(u)),
      total: result.total,
      page: result.page,
      limit: result.limit
    });
  }),

  getById: asyncHandler(async (req, res) => {
    const user = await userService.getById(req.validated.params.id);
    res.status(StatusCodes.OK).json({ success: true, data: toDto(user) });
  }),

  create: asyncHandler(async (req, res) => {
    const user = await userService.create(req.validated.body);
    await auditService.logFromRequest(req, {
      action: "user.create",
      resource: "user",
      resourceId: user._id,
      metadata: { email: user.email, role: user.role }
    });
    res.status(StatusCodes.CREATED).json({ success: true, data: toDto(user) });
  }),

  update: asyncHandler(async (req, res) => {
    const user = await userService.update(req.validated.params.id, req.validated.body);
    await auditService.logFromRequest(req, {
      action: "user.update",
      resource: "user",
      resourceId: user._id,
      metadata: { email: user.email }
    });
    res.status(StatusCodes.OK).json({ success: true, data: toDto(user) });
  }),

  remove: asyncHandler(async (req, res) => {
    await userService.remove(req.validated.params.id, req.user._id);
    await auditService.logFromRequest(req, {
      action: "user.delete",
      resource: "user",
      resourceId: req.validated.params.id
    });
    res.status(StatusCodes.OK).json({ success: true, message: "User deleted" });
  }),

  resetPassword: asyncHandler(async (req, res) => {
    await userService.resetPassword(req.validated.params.id, req.validated.body.password);
    await auditService.logFromRequest(req, {
      action: "user.password.reset",
      resource: "user",
      resourceId: req.validated.params.id
    });
    res.status(StatusCodes.OK).json({ success: true, message: "Password updated" });
  })
};
