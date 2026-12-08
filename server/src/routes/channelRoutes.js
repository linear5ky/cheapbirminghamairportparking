import { Router } from "express";
import { channelController } from "../controllers/channelController.js";
import { requireSupplierAccessToken } from "../middleware/supplierTokenAuth.js";

const router = Router();

const withToken = [requireSupplierAccessToken];

router.get("/insert-product-booking", ...withToken, channelController.insertProductBooking);
router.get("/insert_product_Booking", ...withToken, channelController.insertProductBooking);
router.get("/update-product-booking", ...withToken, channelController.updateProductBooking);
router.get("/update_product_Booking", ...withToken, channelController.updateProductBooking);
router.get("/product-quote", ...withToken, channelController.productQuote);
router.get("/get_product_info", ...withToken, channelController.productQuote);

export default router;
