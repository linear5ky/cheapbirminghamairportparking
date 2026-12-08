import { channelBookingService } from "../services/channelBookingService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const sendLegacy = (res, payload) => {
  res.status(200).json(payload);
};

export const channelController = {
  /** Legacy `insert_product_Booking` — create booking (supplier token + product_code). */
  insertProductBooking: asyncHandler(async (req, res) => {
    const result = await channelBookingService.createBooking(req.query, req.supplier);
    sendLegacy(res, result);
  }),

  /** Legacy `update_product_Booking` — update by `reference` (booking ref). */
  updateProductBooking: asyncHandler(async (req, res) => {
    const result = await channelBookingService.updateBooking(req.query, req.supplier);
    sendLegacy(res, result);
  }),

  /** Priced product list for supplier + airport + stay (legacy `get_product_info` JSON subset). */
  productQuote: asyncHandler(async (req, res) => {
    const result = await channelBookingService.listProductsWithQuotes(req.query, req.supplier);
    sendLegacy(res, result);
  })
};
