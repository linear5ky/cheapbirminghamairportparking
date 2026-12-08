import { StatusCodes } from "http-status-codes";
import { env } from "../config/env.js";
import { Product } from "../models/Product.js";
import { auditService } from "../services/auditService.js";
import { productService } from "../services/productService.js";
import { quoteProductStay } from "../services/productPricingQuoteService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { pinProductToScope } from "../utils/staffScope.js";
import { AppError } from "../utils/AppError.js";

/** Internal product settings that anonymous (public site) requests do not get. */
const INTERNAL_PRODUCT_FIELDS = [
  "commission",
  "operatorId",
  "capacity",
  "adjustPricesByCapacity",
  "capacityThresholdOne",
  "capacityThresholdTwo",
  "capacityThresholdOneIncrease",
  "capacityThresholdTwoIncrease",
  "getLimiterTime"
];

const forPublic = (product) => {
  const out = product?.toObject ? product.toObject() : { ...product };
  for (const f of INTERNAL_PRODUCT_FIELDS) delete out[f];
  return out;
};

export const productController = {
  getById: asyncHandler(async (req, res) => {
    const product = await productService.getById(req.params.id);
    if (!req.user) {
      if (product?.status !== "active") throw new AppError("Product not found", StatusCodes.NOT_FOUND);
      return res.status(StatusCodes.OK).json({ success: true, data: forPublic(product) });
    }
    res.status(StatusCodes.OK).json({ success: true, data: product });
  }),

  quote: asyncHandler(async (req, res) => {
    const product = await productService.getById(req.validated.params.id);
    if (product.status !== "active") {
      res.status(StatusCodes.BAD_REQUEST).json({
        success: false,
        message: "Product is not available."
      });
      return;
    }

    const addonIds = req.validated.query.addonIds
      ? req.validated.query.addonIds
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const data = await quoteProductStay(product.toObject(), {
      departureAt: req.validated.query.departureAt,
      returnAt: req.validated.query.returnAt,
      addonIds
    });

    if (data.blocked) {
      res.status(StatusCodes.BAD_REQUEST).json({
        success: false,
        message: data.reason,
        data: {
          blocked: true,
          reason: data.reason,
          ...(typeof data.days === "number" ? { days: data.days } : {}),
          ...(typeof data.parkingSubtotal === "number" ? { parkingSubtotal: data.parkingSubtotal } : {}),
          ...(typeof data.addonTotal === "number" ? { addonTotal: data.addonTotal } : {}),
          ...(typeof data.subtotalBeforePromo === "number" ? { subtotalBeforePromo: data.subtotalBeforePromo } : {}),
          ...(Array.isArray(data.selectedAddons) ? { selectedAddons: data.selectedAddons } : {}),
          ...(data.pricingMode ? { pricingMode: data.pricingMode } : {})
        }
      });
      return;
    }

    const bookingFee = Number(env.publicBookingFeeAmount || 0);
    const fee = Number.isFinite(bookingFee) && bookingFee > 0 ? bookingFee : 0;
    const totalDueBeforePromo = Number((Number(data.subtotalBeforePromo) + fee).toFixed(2));

    res.status(StatusCodes.OK).json({
      success: true,
      data: {
        blocked: false,
        days: data.days,
        parkingSubtotal: data.parkingSubtotal,
        addonTotal: data.addonTotal,
        subtotalBeforePromo: data.subtotalBeforePromo,
        bookingFee: fee,
        totalDueBeforePromo,
        pricingMode: data.pricingMode,
        selectedAddons: data.selectedAddons
      }
    });
  }),

  getPricing: asyncHandler(async (req, res) => {
    const product = await productService.getById(req.validated.params.id);
    res.status(StatusCodes.OK).json({
      success: true,
      data: {
        productId: product._id,
        code: product.code,
        name: product.name,
        dailyRate: product.dailyRate,
        rateBands: product.rateBands || [],
        dateRanges: product.dateRanges || [],
        closeOuts: product.closeOuts || [],
        addons: product.addons || [],
        adjustPricesByCapacity: product.adjustPricesByCapacity ?? 0,
        capacityThresholdOne: product.capacityThresholdOne ?? null,
        capacityThresholdTwo: product.capacityThresholdTwo ?? null,
        capacityThresholdOneIncrease: product.capacityThresholdOneIncrease ?? null,
        capacityThresholdTwoIncrease: product.capacityThresholdTwoIncrease ?? null,
        linkedOperator: product.linkedOperator ?? null,
        linkedProductCode: product.linkedProductCode || "",
        linkedPriceAmount: product.linkedPriceAmount ?? 0
      }
    });
  }),

  putPricing: asyncHandler(async (req, res) => {
    const { id } = req.validated.params;
    const product = await productService.updatePricing(id, req.validated.body);
    await auditService.logFromRequest(req, {
      action: "product.pricing.update",
      resource: "product",
      resourceId: id,
      metadata: {
        rateBandCount: product.rateBands?.length || 0,
        dateRangeCount: product.dateRanges?.length || 0
      }
    });
    res.status(StatusCodes.OK).json({
      success: true,
      data: {
        productId: product._id,
        code: product.code,
        name: product.name,
        dailyRate: product.dailyRate,
        rateBands: product.rateBands || [],
        dateRanges: product.dateRanges || [],
        closeOuts: product.closeOuts || [],
        addons: product.addons || [],
        adjustPricesByCapacity: product.adjustPricesByCapacity ?? 0,
        capacityThresholdOne: product.capacityThresholdOne ?? null,
        capacityThresholdTwo: product.capacityThresholdTwo ?? null,
        capacityThresholdOneIncrease: product.capacityThresholdOneIncrease ?? null,
        capacityThresholdTwoIncrease: product.capacityThresholdTwoIncrease ?? null,
        linkedOperator: product.linkedOperator ?? null,
        linkedProductCode: product.linkedProductCode || "",
        linkedPriceAmount: product.linkedPriceAmount ?? 0
      }
    });
  }),

  update: asyncHandler(async (req, res) => {
    const { id } = req.validated.params;
    const body = pinProductToScope(req.user, { ...req.validated.body });
    const product = await productService.updateProduct(id, body);
    await auditService.logFromRequest(req, {
      action: "product.update",
      resource: "product",
      resourceId: id,
      metadata: { code: product.code }
    });
    res.status(StatusCodes.OK).json({ success: true, data: product });
  }),

  create: asyncHandler(async (req, res) => {
    const body = pinProductToScope(req.user, { ...req.validated.body });
    if (body.supplierCode) {
      body.supplierCode = String(body.supplierCode).trim().toUpperCase();
    }
    const street = String(body.addressLine ?? body.location ?? "").trim();
    body.location = street;
    body.addons = (body.addons || []).filter((a) => a && String(a.name || "").trim() !== "");
    const product = await Product.create(body);
    res.status(StatusCodes.CREATED).json({ success: true, data: product });
  }),

  remove: asyncHandler(async (req, res) => {
    const { id } = req.validated.params;
    const ok = await productService.softDeleteById(id);
    if (!ok) {
      return res.status(StatusCodes.NOT_FOUND).json({ success: false, message: "Product not found." });
    }
    await auditService.logFromRequest(req, {
      action: "product.delete",
      resource: "product",
      resourceId: id,
      metadata: {}
    });
    res.status(StatusCodes.NO_CONTENT).send();
  }),

  duplicate: asyncHandler(async (req, res) => {
    const { id } = req.validated.params;
    const product = await productService.duplicateById(id);
    await auditService.logFromRequest(req, {
      action: "product.duplicate",
      resource: "product",
      resourceId: product._id,
      metadata: { sourceId: id, code: product.code }
    });
    res.status(StatusCodes.CREATED).json({ success: true, data: product });
  }),

  /** POST multipart field `file` — stores image on disk; returns filename for `logo` on the product record. */
  uploadLogo: asyncHandler(async (req, res) => {
    if (!req.file?.filename) {
      res.status(StatusCodes.BAD_REQUEST).json({ success: false, message: "No image file uploaded" });
      return;
    }
    const { filename } = req.file;
    if (filename.length > 255) {
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({ success: false, message: "Stored filename too long" });
      return;
    }
    await auditService.logFromRequest(req, {
      action: "product.upload_logo",
      resource: "product",
      resourceId: "upload",
      metadata: { filename }
    });
    res.status(StatusCodes.CREATED).json({ success: true, data: { filename } });
  }),

  list: asyncHandler(async (req, res) => {
    // The public site only ever sees active products; staff can list inactive ones too.
    const filter = req.query.activeOnly === "true" || !req.user ? { status: "active" } : {};
    /** Legacy `tbl_products.exclusive_to_website_id` — public sites only list products tied to that website. */
    const widRaw = req.query.websiteId != null ? String(req.query.websiteId).trim() : "";
    const wid =
      widRaw && /^\d+$/.test(widRaw) && Number(widRaw) > 0 ? Number(widRaw) : null;
    if (wid != null) {
      filter.$or = [
        { exclusiveWebsiteId: wid },
        { exclusiveWebsiteId: 0 },
        { exclusiveWebsiteId: null }
      ];
    }

    const paginate = req.query.page != null || req.query.limit != null;
    if (paginate) {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(Math.max(1, Number(req.query.limit) || 10), 100);
      const skip = (page - 1) * limit;
      const [data, total] = await Promise.all([
        Product.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        Product.countDocuments(filter)
      ]);
      return res.status(StatusCodes.OK).json({ success: true, data: req.user ? data : data.map(forPublic), total, page, limit });
    }
    const data = await Product.find(filter).sort({ createdAt: -1 });
    res.status(StatusCodes.OK).json({ success: true, data: req.user ? data : data.map(forPublic) });
  })
};
