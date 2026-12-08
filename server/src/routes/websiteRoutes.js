import { Router } from "express";
import { websiteController } from "../controllers/websiteController.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { contactEnquirySchema } from "../validators/websiteValidators.js";
import { contactLimiter } from "../middleware/rateLimits.js";

const router = Router();

router.get("/config", websiteController.getByDomain);
router.post(
  "/contact-enquiry",
  contactLimiter,
  validateRequest(contactEnquirySchema),
  websiteController.submitContactEnquiry
);

export default router;
