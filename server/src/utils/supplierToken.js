import crypto from "crypto";

/** Legacy-style alphanumeric token (see `supplier::generateToken`). */
export const generateSupplierAccessToken = (length = 42) => {
  const base64 = crypto.randomBytes(length).toString("base64");
  const clean = base64.replace(/[^A-Za-z0-9]/g, "");
  return clean.slice(0, length);
};
