import { Router } from "express";
import { supplierController } from "../controllers/supplierController.js";
import { authenticate } from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { validateRequest } from "../middleware/validateRequest.js";
import {
  createSupplierSchema,
  listSuppliersSchema,
  supplierIdParamSchema,
  updateSupplierSchema
} from "../validators/supplierValidators.js";

const router = Router();

router.use(authenticate);

router.get("/", requirePermission("suppliers:read"), validateRequest(listSuppliersSchema), supplierController.list);
router.get("/:id", requirePermission("suppliers:read"), validateRequest(supplierIdParamSchema), supplierController.getById);
router.post(
  "/",
  requirePermission("suppliers:write"),
  validateRequest(createSupplierSchema),
  supplierController.create
);
router.patch(
  "/:id",
  requirePermission("suppliers:write"),
  validateRequest(updateSupplierSchema),
  supplierController.update
);
router.delete(
  "/:id",
  requirePermission("suppliers:write"),
  validateRequest(supplierIdParamSchema),
  supplierController.remove
);
router.post(
  "/:id/regenerate-token",
  requirePermission("suppliers:write"),
  validateRequest(supplierIdParamSchema),
  supplierController.regenerateToken
);

export default router;
