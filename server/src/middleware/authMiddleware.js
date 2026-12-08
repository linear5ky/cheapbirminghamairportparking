import jwt from "jsonwebtoken";
import { StatusCodes } from "http-status-codes";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const authenticate = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    throw new AppError("Authentication token is missing", StatusCodes.UNAUTHORIZED);
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new AppError("Session expired or invalid. Please sign in again.", StatusCodes.UNAUTHORIZED);
  }
  if (payload.typ === "refresh") {
    throw new AppError("Invalid token type", StatusCodes.UNAUTHORIZED);
  }
  const user = await User.findById(payload.sub).select("-password");

  if (!user || user.status !== "active") {
    throw new AppError("User is not authorized", StatusCodes.UNAUTHORIZED);
  }

  req.user = user;
  next();
});

export const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return next(new AppError("You do not have permission", StatusCodes.FORBIDDEN));
  }
  next();
};

/** Sets req.user when a valid access token is sent; requests without one carry on as anonymous. */
export const optionalAuthenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || "";
  if (authHeader.startsWith("Bearer ")) {
    try {
      const payload = jwt.verify(authHeader.slice(7), env.jwtSecret);
      if (payload.typ !== "refresh") {
        const user = await User.findById(payload.sub).select("-password");
        if (user && user.status === "active") req.user = user;
      }
    } catch {
      // An expired or invalid token is treated as no token.
    }
  }
  next();
});
