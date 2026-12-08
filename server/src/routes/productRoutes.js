import multer from "multer";
import { Router } from "express";
import { productController } from "../controllers/productController.js";
import { authenticate, authorize, optionalAuthenticate } from "../middleware/authMiddleware.js";
import { Product } from "../models/Product.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { assertProductInScope } from "../utils/staffScope.js";
import { productLogoUpload } from "../middleware/productLogoUpload.js";
import { validateRequest } from "../middleware/validateRequest.js";
import {
  productIdParamSchema,
  productQuoteSchema,
  updateProductPricingSchema
} from "../validators/productPricingValidators.js";
import { createProductSchema, updateProductSchema } from "../validators/productValidators.js";

const router = Router();

/** Staff may only change products inside their operator/airport scope (utils/staffScope.js). */
const requireProductInScope = asyncHandler(async (req, _res, next) => {
  const product = await Product.findById(req.params.id);
  if (product) assertProductInScope(req.user, product.toObject ? product.toObject() : product);
  next();
});

function runProductLogoUpload(req, res, next) {
  productLogoUpload.single("file")(req, res, (err) => {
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

router.get("/", optionalAuthenticate, productController.list);
router.post("/", authenticate, authorize("admin", "operator"), validateRequest(createProductSchema), productController.create);
router.post(
  "/upload-logo",
  authenticate,
  authorize("admin", "operator"),
  runProductLogoUpload,
  productController.uploadLogo
);

router.delete(
  "/:id",
  authenticate,
  authorize("admin", "operator"),
  validateRequest(productIdParamSchema),
  requireProductInScope,
  productController.remove
);
router.post(
  "/:id/duplicate",
  authenticate,
  authorize("admin", "operator"),
  validateRequest(productIdParamSchema),
  requireProductInScope,
  productController.duplicate
);

router.get(
  "/:id/pricing",
  authenticate,
  authorize("admin", "operator"),
  validateRequest(productIdParamSchema),
  requireProductInScope,
  productController.getPricing
);
router.put(
  "/:id/pricing",
  authenticate,
  authorize("admin", "operator"),
  validateRequest(updateProductPricingSchema),
  requireProductInScope,
  productController.putPricing
);

router.get("/:id/quote", validateRequest(productQuoteSchema), productController.quote);

router.patch(
  "/:id",
  authenticate,
  authorize("admin", "operator"),
  validateRequest(updateProductSchema),
  requireProductInScope,
  productController.update
);

router.get("/:id", optionalAuthenticate, productController.getById);

export default router;
