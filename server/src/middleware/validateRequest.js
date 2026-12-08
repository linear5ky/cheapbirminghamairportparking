import { StatusCodes } from "http-status-codes";
import { AppError } from "../utils/AppError.js";
import { formatZodIssues } from "../utils/formatZodIssues.js";

export const validateRequest = (schema) => (req, res, next) => {
  const result = schema.safeParse({
    body: req.body,
    params: req.params,
    query: req.query
  });

  if (!result.success) {
    const flat = result.error.flatten();
    const summary = formatZodIssues(result.error.issues);
    return next(
      new AppError(summary || "Validation failed", StatusCodes.BAD_REQUEST, flat)
    );
  }

  req.validated = result.data;
  next();
};
