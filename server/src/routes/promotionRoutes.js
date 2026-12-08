import express from "express";
import { promotionController } from "../controllers/promotionController.js";
import { authenticate } from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { validateRequest } from "../middleware/validateRequest.js";
import {
  createPromotionSchema,
  listPromotionsSchema,
  patchPromotionSchema,
  promotionIdSchema
} from "../validators/promotionValidators.js";

export const promotionRoutes = express.Router();

promotionRoutes.use(authenticate);

promotionRoutes.get(
  "/",
  requirePermission("promotions:read"),
  validateRequest(listPromotionsSchema),
  promotionController.list
);
promotionRoutes.post(
  "/",
  requirePermission("promotions:write"),
  validateRequest(createPromotionSchema),
  promotionController.create
);
promotionRoutes.get(
  "/:id",
  requirePermission("promotions:read"),
  validateRequest(promotionIdSchema),
  promotionController.getById
);
promotionRoutes.patch(
  "/:id",
  requirePermission("promotions:write"),
  validateRequest(patchPromotionSchema),
  promotionController.update
);
promotionRoutes.delete(
  "/:id",
  requirePermission("promotions:write"),
  validateRequest(promotionIdSchema),
  promotionController.remove
);
