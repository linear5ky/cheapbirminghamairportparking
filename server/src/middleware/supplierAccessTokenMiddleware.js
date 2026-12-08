import { StatusCodes } from "http-status-codes";
import { Supplier } from "../models/Supplier.js";
import { AppError } from "../utils/AppError.js";

function extractToken(req) {
  const auth = req.headers.authorization;
  if (auth && /^Bearer\s+/i.test(auth)) {
    return String(auth.replace(/^Bearer\s+/i, "")).trim();
  }
  const h = req.headers["x-access-token"] || req.headers["x-supplier-token"];
  if (h) return String(h).trim();
  const q = req.query?.access_token;
  if (q) return String(q).trim();
  return "";
}

/**
 * Authenticates supplier integration calls using `tbl_supplier.access_token`.
 * Sets `req.supplier` to `{ id, code, name }` on success.
 */
export const authenticateSupplierAccessToken = async (req, _res, next) => {
  try {
    const token = extractToken(req);
    if (!token) {
      throw new AppError(
        "Missing access token (use Authorization: Bearer, X-Access-Token header, or access_token query)",
        StatusCodes.UNAUTHORIZED
      );
    }
    const doc = await Supplier.findByAccessToken(token);
    if (!doc || doc.status !== "active") {
      throw new AppError("Invalid or inactive supplier access token", StatusCodes.UNAUTHORIZED);
    }
    req.supplier = { id: doc._id, code: String(doc.code || "").trim().toUpperCase(), name: doc.name };
    next();
  } catch (e) {
    next(e);
  }
};
