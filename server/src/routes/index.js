import { Router } from "express";
import agentRoutes from "./agentRoutes.js";
import auditRoutes from "./auditRoutes.js";
import authRoutes from "./authRoutes.js";
import channelRoutes from "./channelRoutes.js";
import bookingRoutes from "./bookingRoutes.js";
import invoiceRoutes from "./invoiceRoutes.js";
import operatorRoutes from "./operatorRoutes.js";
import paymentRoutes from "./paymentRoutes.js";
import { promotionRoutes } from "./promotionRoutes.js";
import productRoutes from "./productRoutes.js";
import reportRoutes from "./reportRoutes.js";
import reviewRoutes from "./reviewRoutes.js";
import settingRoutes from "./settingRoutes.js";
import supplierApiRoutes from "./supplierApiRoutes.js";
import supplierRoutes from "./supplierRoutes.js";
import userRoutes from "./userRoutes.js";
import websiteRoutes from "./websiteRoutes.js";
import websitesRoutes from "./websitesRoutes.js";

const router = Router();

router.get("/health", (req, res) => {
  res.json({ success: true, message: "Booking MERN API healthy" });
});

router.use("/auth", authRoutes);
router.use("/channel", channelRoutes);
router.use("/users", userRoutes);
router.use("/audit-logs", auditRoutes);
router.use("/bookings", bookingRoutes);
router.use("/products", productRoutes);
router.use("/reports", reportRoutes);
router.use("/invoices", invoiceRoutes);
router.use("/agents", agentRoutes);
router.use("/operators", operatorRoutes);
router.use("/suppliers", supplierRoutes);
/** External supplier integrations (tbl_supplier.access_token). */
router.use("/supplier/v1", supplierApiRoutes);
router.use("/promotions", promotionRoutes);
router.use("/payments", paymentRoutes);
router.use("/reviews", reviewRoutes);
router.use("/settings", settingRoutes);
router.use("/website", websiteRoutes);
router.use("/websites", websitesRoutes);

export default router;
