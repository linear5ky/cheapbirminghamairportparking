import { Router } from "express";
import { userController } from "../controllers/userController.js";
import { authenticate } from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { validateRequest } from "../middleware/validateRequest.js";
import {
  createUserSchema,
  listUsersSchema,
  resetUserPasswordSchema,
  updateUserSchema,
  userIdParamSchema
} from "../validators/userValidators.js";

const router = Router();

router.use(authenticate, requirePermission("users:manage"));

router.get("/", validateRequest(listUsersSchema), userController.list);
router.get("/:id", validateRequest(userIdParamSchema), userController.getById);
router.post("/", validateRequest(createUserSchema), userController.create);
router.patch("/:id", validateRequest(updateUserSchema), userController.update);
router.delete("/:id", validateRequest(userIdParamSchema), userController.remove);
router.post("/:id/reset-password", validateRequest(resetUserPasswordSchema), userController.resetPassword);

export default router;
