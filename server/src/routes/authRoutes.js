import { Router } from "express";
import { authController } from "../controllers/authController.js";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import { validateRequest } from "../middleware/validateRequest.js";
import {
  changePasswordSchema,
  loginSchema,
  logoutSchema,
  refreshSchema,
  registerSchema,
  updateProfileSchema
} from "../validators/authValidators.js";
import { loginLimiter } from "../middleware/rateLimits.js";

const router = Router();

router.post("/register", authenticate, authorize("admin"), validateRequest(registerSchema), authController.register);
router.post("/login", loginLimiter, validateRequest(loginSchema), authController.login);
router.post("/refresh", validateRequest(refreshSchema), authController.refresh);
router.post("/logout", validateRequest(logoutSchema), authController.logout);
router.get("/me", authenticate, authController.me);
router.patch("/profile", authenticate, validateRequest(updateProfileSchema), authController.updateProfile);
router.post(
  "/change-password",
  authenticate,
  validateRequest(changePasswordSchema),
  authController.changePassword
);

export default router;
