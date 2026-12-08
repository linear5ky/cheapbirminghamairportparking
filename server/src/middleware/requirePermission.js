import { StatusCodes } from "http-status-codes";
import { hasEveryPermission } from "../config/permissions.js";
import { AppError } from "../utils/AppError.js";

export const requirePermission = (...required) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError("Authentication required", StatusCodes.UNAUTHORIZED));
  }
  if (!hasEveryPermission(req.user, ...required)) {
    return next(new AppError("You do not have permission for this action", StatusCodes.FORBIDDEN));
  }
  next();
};
