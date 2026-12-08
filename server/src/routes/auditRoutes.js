import { Router } from "express";
import { auditController } from "../controllers/auditController.js";
import { authenticate } from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/requirePermission.js";

const router = Router();

router.use(authenticate, requirePermission("audit:read"));
router.get("/", auditController.list);

export default router;
