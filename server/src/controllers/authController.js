import { StatusCodes } from "http-status-codes";
import { attachRefreshCookie, clearRefreshCookie, readRefreshCookie } from "../config/authCookies.js";
import { getEffectivePermissions } from "../config/permissions.js";
import { authService } from "../services/authService.js";
import { auditService } from "../services/auditService.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

/** Puts refresh token in HttpOnly cookie; JSON only carries access token + user. */
function sendAuthPayload(res, statusCode, result) {
  const { refreshToken, ...safe } = result;
  attachRefreshCookie(res, refreshToken);
  res.status(statusCode).json({ success: true, ...safe });
}

export const authController = {
  register: asyncHandler(async (req, res) => {
    const result = await authService.register(req.validated.body);
    sendAuthPayload(res, StatusCodes.CREATED, result);
  }),

  login: asyncHandler(async (req, res) => {
    const { email, password } = req.validated.body;
    const result = await authService.login(email, password);
    await auditService.logFromRequest(req, {
      actorId: result.user.id,
      action: "auth.login.success",
      resource: "session",
      metadata: { email: result.user.email }
    });
    sendAuthPayload(res, StatusCodes.OK, result);
  }),

  refresh: asyncHandler(async (req, res) => {
    const fromCookie = readRefreshCookie(req);
    if (!fromCookie) {
      throw new AppError("Refresh session missing", StatusCodes.UNAUTHORIZED);
    }
    const result = await authService.refresh(fromCookie);
    sendAuthPayload(res, StatusCodes.OK, result);
  }),

  logout: asyncHandler(async (req, res) => {
    const rt = readRefreshCookie(req);
    if (rt) {
      await authService.logout(rt);
    }
    clearRefreshCookie(res);
    res.status(StatusCodes.OK).json({ success: true, message: "Logged out" });
  }),

  me: asyncHandler(async (req, res) => {
    const u = req.user.toObject();
    delete u.password;
    res.status(StatusCodes.OK).json({
      success: true,
      user: { ...u, permissions: getEffectivePermissions(req.user) }
    });
  }),

  updateProfile: asyncHandler(async (req, res) => {
    const user = await authService.updateProfile(req.user._id, req.validated.body);
    await auditService.logFromRequest(req, {
      action: "user.profile.update",
      resource: "user",
      resourceId: req.user._id
    });
    res.status(StatusCodes.OK).json({ success: true, user });
  }),

  changePassword: asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.validated.body;
    await authService.changePassword(req.user._id, currentPassword, newPassword);
    await auditService.logFromRequest(req, {
      action: "user.password.change",
      resource: "user",
      resourceId: req.user._id
    });
    res.status(StatusCodes.OK).json({ success: true, message: "Password updated" });
  })
};
