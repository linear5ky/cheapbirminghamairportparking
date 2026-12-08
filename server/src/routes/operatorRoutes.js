import { Router } from "express";
import { operatorController } from "../controllers/operatorController.js";
import { authenticate } from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { validateRequest } from "../middleware/validateRequest.js";
import {
  createOperatorSchema,
  listOperatorsSchema,
  operatorIdParamSchema,
  updateOperatorSchema
} from "../validators/operatorValidators.js";

const router = Router();

router.use(authenticate);

router.get("/", requirePermission("operators:read"), validateRequest(listOperatorsSchema), operatorController.list);
router.get("/:id", requirePermission("operators:read"), validateRequest(operatorIdParamSchema), operatorController.getById);
router.post(
  "/",
  requirePermission("operators:write"),
  validateRequest(createOperatorSchema),
  operatorController.create
);
router.patch(
  "/:id",
  requirePermission("operators:write"),
  validateRequest(updateOperatorSchema),
  operatorController.update
);
router.delete(
  "/:id",
  requirePermission("operators:write"),
  validateRequest(operatorIdParamSchema),
  operatorController.remove
);

export default router;
