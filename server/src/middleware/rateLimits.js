import rateLimit from "express-rate-limit";
import { StatusCodes } from "http-status-codes";
import { AppError } from "../utils/AppError.js";

/**
 * Attempt limits for the endpoints anyone can call, per client IP (IPv6 grouped by /56, the
 * library default). Counts are kept in memory, so they reset on restart and assume one API
 * process. Behind a proxy, `TRUST_PROXY` must be set so req.ip is the visitor, not the proxy.
 */
const limit = (windowMs, max, message, extra = {}) =>
  rateLimit({
    windowMs,
    limit: max,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new AppError(message, StatusCodes.TOO_MANY_REQUESTS)),
    ...extra
  });

const MINUTE = 60 * 1000;

/** Failed sign-ins only, so staff who sign in correctly are never locked out. */
export const loginLimiter = limit(15 * MINUTE, 10, "Too many sign-in attempts. Try again in 15 minutes.", {
  skipSuccessfulRequests: true
});

export const paymentLimiter = limit(15 * MINUTE, 20, "Too many payment attempts. Try again later.");

export const contactLimiter = limit(60 * MINUTE, 5, "Too many messages sent. Try again later.");

export const reviewLimiter = limit(60 * MINUTE, 10, "Too many reviews sent. Try again later.");
