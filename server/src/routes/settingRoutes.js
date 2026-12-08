import { Router } from "express";
import { settingController } from "../controllers/settingController.js";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { saveSettingSchema } from "../validators/settingValidators.js";

const router = Router();

router.use(authenticate, authorize("admin"));
router.get("/", settingController.getGlobal);
router.put("/", validateRequest(saveSettingSchema), settingController.saveGlobal);

export default router;
