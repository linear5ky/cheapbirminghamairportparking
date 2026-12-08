import { Router } from "express";
import { reportController } from "../controllers/reportController.js";
import { authenticate, authorize } from "../middleware/authMiddleware.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { promotionReportSchema, reportFilterSchema } from "../validators/reportValidators.js";

const router = Router();

router.use(authenticate, authorize("admin", "operator", "agent"));
router.get("/bookings", validateRequest(reportFilterSchema), reportController.bookings);
router.get("/performance", validateRequest(reportFilterSchema), reportController.performance);
router.get("/refunds", validateRequest(reportFilterSchema), reportController.refunds);
router.get("/departure-return", validateRequest(reportFilterSchema), reportController.departureReturn);
router.get("/passenger-volume", validateRequest(reportFilterSchema), reportController.passengerVolume);
router.get("/performance-by-airport", validateRequest(reportFilterSchema), reportController.performanceByAirport);
router.get("/promotions", validateRequest(promotionReportSchema), reportController.promotions);

export default router;
