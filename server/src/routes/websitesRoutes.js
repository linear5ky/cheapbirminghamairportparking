import multer from "multer";
import { Router } from "express";
import { websitesController } from "../controllers/websitesController.js";
import { authenticate } from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { websiteAssetUpload } from "../middleware/websiteAssetUpload.js";
import {
  createWebsiteSchema,
  listWebsitesSchema,
  updateWebsiteSchema,
  websiteIdParamSchema
} from "../validators/websiteValidators.js";

const router = Router();

router.use(authenticate);

function runWebsiteUpload(req, res, next) {
  websiteAssetUpload.single("file")(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      const message =
        err.code === "LIMIT_FILE_SIZE" ? "Image must be 3MB or smaller." : err.message || "Upload failed";
      res.status(400).json({ success: false, message });
      return;
    }
    if (err) {
      res.status(400).json({ success: false, message: err.message || "Upload failed" });
      return;
    }
    next();
  });
}

router.get("/", requirePermission("websites:read"), validateRequest(listWebsitesSchema), websitesController.list);
router.post(
  "/upload-asset",
  requirePermission("websites:write"),
  runWebsiteUpload,
  websitesController.uploadAsset
);
router.get(
  "/:id",
  requirePermission("websites:read"),
  validateRequest(websiteIdParamSchema),
  websitesController.getById
);
router.post(
  "/",
  requirePermission("websites:write"),
  validateRequest(createWebsiteSchema),
  websitesController.create
);
router.patch(
  "/:id",
  requirePermission("websites:write"),
  validateRequest(updateWebsiteSchema),
  websitesController.update
);
router.delete(
  "/:id",
  requirePermission("websites:write"),
  validateRequest(websiteIdParamSchema),
  websitesController.remove
);

export default router;
