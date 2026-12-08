import { Supplier } from "../models/Supplier.js";
import { asyncHandler } from "../utils/asyncHandler.js";

/**
 * Legacy supplier API: `access_token` query param matches `Supplier.accessToken`.
 */
export const requireSupplierAccessToken = asyncHandler(async (req, res, next) => {
  const token = req.query.access_token;
  if (!token || !String(token).trim()) {
    res.status(400).json({ code: 0, error: "access_token is missing" });
    return;
  }

  const supplier = await Supplier.findOne({
    accessToken: String(token).trim(),
    status: "active"
  }).select("+accessToken");

  if (!supplier) {
    res.status(403).json({ code: 0, error: "Not Authorized" });
    return;
  }

  req.supplier = supplier;
  next();
});
