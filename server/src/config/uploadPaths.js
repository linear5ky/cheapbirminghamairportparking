import fs from "fs";
import path from "path";

/** Absolute directory for website logo / reviews images (served under /api/v1/uploads/websites). */
export const websiteUploadsDir = path.join(process.cwd(), "uploads", "websites");

/** Product logos — legacy reference-app used `logos/products/`; MERN serves under /api/v1/uploads/products. */
export const productUploadsDir = path.join(process.cwd(), "uploads", "products");

export function ensureWebsiteUploadsDir() {
  fs.mkdirSync(websiteUploadsDir, { recursive: true });
}

export function ensureProductUploadsDir() {
  fs.mkdirSync(productUploadsDir, { recursive: true });
}
