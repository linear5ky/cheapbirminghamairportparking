import { Router } from "express";
import { reviewController } from "../controllers/reviewController.js";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { addReviewSchema, publicReviewGetSchema, updateReviewStatusSchema } from "../validators/reviewValidators.js";
import { reviewLimiter } from "../middleware/rateLimits.js";

const router = Router();

router.get("/public", validateRequest(publicReviewGetSchema), reviewController.publicList);
router.post("/public", reviewLimiter, validateRequest(addReviewSchema), reviewController.add);

router.get("/", authenticate, authorize("admin", "operator"), reviewController.adminList);
router.get("/stats", authenticate, authorize("admin", "operator"), reviewController.stats);
router.patch(
  "/:id/status",
  authenticate,
  authorize("admin", "operator"),
  validateRequest(updateReviewStatusSchema),
  reviewController.updateStatus
);

export default router;
