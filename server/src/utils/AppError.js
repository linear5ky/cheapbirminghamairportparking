export class AppError extends Error {
  constructor(message, statusCode = 500, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

/** What to tell a client about an error: an AppError's own 4xx message, otherwise `fallback`. */
export const clientMessage = (err, fallback) =>
  err instanceof AppError && err.statusCode < 500 ? err.message : fallback;
