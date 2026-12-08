import multer from "multer";
import path from "path";
import { ensureWebsiteUploadsDir, websiteUploadsDir } from "../config/uploadPaths.js";

const MAX_BYTES = 3 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);
const MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/gif": ".gif",
  "image/webp": ".webp"
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureWebsiteUploadsDir();
    cb(null, websiteUploadsDir);
  },
  filename: (_req, file, cb) => {
    const origExt = path.extname(file.originalname || "").toLowerCase();
    const safeExt = MIME_TO_EXT[file.mimetype] || origExt || ".jpg";
    const base = path
      .basename(file.originalname || "image", origExt)
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 48);
    cb(null, `${base || "image"}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${safeExt}`);
  }
});

function fileFilter(_req, file, cb) {
  if (!ALLOWED_MIME.has(file.mimetype)) {
    cb(new Error("Only JPEG, PNG, GIF, or WebP images are allowed."));
    return;
  }
  cb(null, true);
}

export const websiteAssetUpload = multer({
  storage,
  limits: { fileSize: MAX_BYTES },
  fileFilter
});
