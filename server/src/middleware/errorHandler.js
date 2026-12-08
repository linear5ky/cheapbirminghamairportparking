import { StatusCodes } from "http-status-codes";

export const notFoundHandler = (req, res) => {
  res.status(StatusCodes.NOT_FOUND).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`
  });
};

/**
 * Client errors (4xx, e.g. AppError and validation) keep their message. Anything else is logged here
 * and answered with a generic message, so database and library errors never reach the browser.
 */
export const errorHandler = (err, req, res, next) => {
  const status = Number(err.statusCode || err.status) || StatusCodes.INTERNAL_SERVER_ERROR;

  if (res.headersSent) {
    return next(err);
  }

  if (status >= 500) {
    // eslint-disable-next-line no-console
    console.error(`${req.method} ${req.path} failed:`, err);
    return res.status(status).json({ success: false, message: "Something went wrong. Please try again." });
  }

  res.status(status).json({
    success: false,
    message: err.expose === false ? "Bad request" : err.message || "Bad request",
    details: err.details || null
  });
};
