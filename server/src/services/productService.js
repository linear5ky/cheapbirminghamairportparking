import crypto from "node:crypto";
import { StatusCodes } from "http-status-codes";
import { getKnex } from "../db/knex.js";
import { loadProductPricing, saveProductPricing } from "../db/productPricingLegacy.js";
import { T } from "../db/tables.js";
import { Product } from "../models/Product.js";
import { AppError } from "../utils/AppError.js";

/** Legacy `tbl_products.product_code` is often VARCHAR(32); keep duplicates safely under this. */
const DUPLICATE_PRODUCT_CODE_MAX_LEN = 32;

/**
 * Remove stacked `-dupli{timestamp}` tails so duplicating a clone does not grow the code unbounded.
 */
function productCodeStemForDuplicate(code) {
  let s = String(code ?? "PROD").trim() || "PROD";
  let prev;
  do {
    prev = s;
    s = s.replace(/-dupli\d+$/i, "");
  } while (s !== prev);
  return s || "PROD";
}

/**
 * Short unique code for a duplicate row (fits typical legacy VARCHAR(32) on `product_code`).
 */
function buildDuplicateProductCode(originalCode) {
  const stemRaw = productCodeStemForDuplicate(originalCode);
  const stem = stemRaw.replace(/[^\w-]/g, "").slice(0, 12) || "PROD";
  const suffix = `d${Date.now().toString(36)}${Math.floor(Math.random() * 46655)
    .toString(36)
    .padStart(2, "0")}`;
  let candidate = `${stem}-${suffix}`;
  if (candidate.length > DUPLICATE_PRODUCT_CODE_MAX_LEN) {
    const hash = crypto
      .createHash("sha256")
      .update(`${originalCode}-${Date.now()}-${suffix}`)
      .digest("hex")
      .slice(0, 8);
    candidate = `${stem.slice(0, Math.max(1, DUPLICATE_PRODUCT_CODE_MAX_LEN - 9))}-${hash}`.slice(
      0,
      DUPLICATE_PRODUCT_CODE_MAX_LEN
    );
  }
  return candidate;
}

/** Match legacy `tbl_products` NOT NULL capacity threshold columns when cloning a row. */
function legacyNotNullThreshold(v) {
  if (v == null || v === "") return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export const productService = {
  async getById(id) {
    const product = await Product.findById(id);
    if (!product) {
      throw new AppError("Product not found", StatusCodes.NOT_FOUND);
    }
    return product;
  },

  /**
   * Update tbl_products + wizard-managed addons (legacy addon rows). Does not replace rate bands / ranges / close-outs.
   */
  async updateProduct(id, changes) {
    const product = await this.getById(id);
    // Fields the request leaves out keep their current values (the admin form sends them all).
    const current = product.toObject ? product.toObject() : { ...product };
    const provided = Object.fromEntries(Object.entries(changes).filter(([, v]) => v !== undefined));
    const body = { ...current, ...provided };
    const street = String(body.addressLine ?? body.location ?? "").trim();

    product.supplierCode = String(body.supplierCode || "").trim().toUpperCase();
    product.name = body.name.trim();
    product.airport = String(body.airport || "").trim();
    product.location = street;
    product.addressLine = street;
    product.postcode = String(body.postcode || "").trim();
    product.telephone = String(body.telephone || "").trim();
    product.latitude = String(body.latitude || "").trim();
    product.longitude = String(body.longitude || "").trim();
    product.logo = String(body.logo || "").trim();
    product.operatorId =
      body.operatorId === undefined || body.operatorId === "" || body.operatorId === "*"
        ? ""
        : String(body.operatorId);
    product.exclusiveWebsiteId =
      body.exclusiveWebsiteId === undefined || body.exclusiveWebsiteId === "" || body.exclusiveWebsiteId === "*"
        ? "*"
        : String(body.exclusiveWebsiteId);
    product.distanceMiles =
      body.distanceMiles != null && body.distanceMiles !== "" ? String(body.distanceMiles) : "";
    product.transferTime = body.transferTime != null && body.transferTime !== "" ? String(body.transferTime) : "";
    product.parkingType = body.parkingType;
    product.noticePeriod = body.noticePeriod != null && body.noticePeriod !== "" ? String(body.noticePeriod) : "";
    product.openingTime = String(body.openingTime || "").trim();
    product.closingTime = String(body.closingTime || "").trim();
    product.commission = body.commission != null && body.commission !== "" ? String(body.commission) : "";
    product.linkedProductCode = String(body.linkedProductCode || "").trim();
    product.linkedPriceAmount = Number(body.linkedPriceAmount) || 0;
    product.getLimiterTime = String(body.getLimiterTime || "").trim();
    product.directions = String(body.directions || "").trim();
    product.introduction = String(body.introduction || "").trim();
    product.information = String(body.information || "").trim();
    product.securityMeasures = String(body.securityMeasures || "").trim();
    product.arrivalProcedures = String(body.arrivalProcedures || "").trim();
    product.departureProcedures = String(body.departureProcedures || "").trim();
    product.disabledFacilities = String(body.disabledFacilities || "").trim();
    product.transfers = String(body.transfers || "").trim();
    product.dailyRate = Number(body.dailyRate) || 0;
    product.scoreAccessibility = Number(body.scoreAccessibility) || 0;
    product.scoreEfficiency = Number(body.scoreEfficiency) || 0;
    product.scoreSecurity = Number(body.scoreSecurity) || 0;
    product.usefulInformation = String(body.usefulInformation || "").trim();
    product.driverContact = String(body.driverContact || "").trim();
    product.parkingFacilityContact = String(body.parkingFacilityContact || "").trim();
    product.whatToDoWhenYouArrive = String(body.whatToDoWhenYouArrive || "").trim();
    product.whatToDoWhenYouReturn = String(body.whatToDoWhenYouReturn || "").trim();
    product.securityInformation = String(body.securityInformation || "").trim();
    product.capacity = Number(body.capacity) || 0;
    product.adjustPricesByCapacity = Number(body.adjustPricesByCapacity) || 0;
    product.capacityThresholdOne = body.capacityThresholdOne ?? null;
    product.capacityThresholdTwo = body.capacityThresholdTwo ?? null;
    product.capacityThresholdOneIncrease = body.capacityThresholdOneIncrease ?? null;
    product.capacityThresholdTwoIncrease = body.capacityThresholdTwoIncrease ?? null;

    if (body.status !== undefined) {
      product.status = body.status;
    }

    product.addons = (body.addons || [])
      .filter((a) => a && String(a.name || "").trim() !== "")
      .map((a) => ({
        name: String(a.name).trim(),
        price: Number(a.price) || 0,
        description: String(a.description || "").trim(),
        active: a.active !== false
      }));

    await product.save();
    return Product.findById(id);
  },

  async updatePricing(id, body) {
    const product = await Product.findById(id);
    if (!product) {
      throw new AppError("Product not found", StatusCodes.NOT_FOUND);
    }

    const dateRanges = (body.dateRanges || []).map((r) => ({
      ...r,
      dateFrom: new Date(r.dateFrom),
      dateTo: new Date(r.dateTo)
    }));

    const closeOuts = (body.closeOuts || []).map((c) => ({
      closeOutType: c.closeOutType,
      dateFrom: new Date(c.dateFrom),
      dateTo: new Date(c.dateTo)
    }));

    product.rateBands = body.rateBands || [];
    product.dateRanges = dateRanges;
    product.closeOuts = closeOuts;
    product.addons = body.addons || [];
    product.markModified("rateBands");
    product.markModified("dateRanges");
    product.markModified("closeOuts");
    product.markModified("addons");

    const commercial = [
      "adjustPricesByCapacity",
      "capacityThresholdOne",
      "capacityThresholdTwo",
      "capacityThresholdOneIncrease",
      "capacityThresholdTwoIncrease",
      "linkedProductCode",
      "linkedPriceAmount"
    ];
    for (const key of commercial) {
      if (body[key] !== undefined) {
        product[key] = body[key];
      }
    }
    if (body.linkedOperator !== undefined) {
      product.linkedOperator = body.linkedOperator || null;
    }

    await product.save();
    return Product.findById(id);
  },

  /** Soft-delete (legacy `deleted_at`). */
  async softDeleteById(id) {
    const db = getKnex();
    const sid = Number(id);
    if (!Number.isFinite(sid)) return false;
    const n = await db(T.products).where({ id: sid }).whereNull("deleted_at").update({
      deleted_at: new Date(),
      updated_at: new Date()
    });
    return n > 0;
  },

  /**
   * Clone tbl_products row + pricing tables (bands, ranges, close-outs, addons).
   * Mirrors legacy `products/duplicate` intent with a unique product_code suffix.
   */
  async duplicateById(id) {
    const db = getKnex();
    const sid = Number(id);
    if (!Number.isFinite(sid)) {
      throw new AppError("Product not found", StatusCodes.NOT_FOUND);
    }
    const row = await db(T.products).where({ id: sid }).first();
    if (!row || row.deleted_at) {
      throw new AppError("Product not found", StatusCodes.NOT_FOUND);
    }

    const newRow = { ...row };
    delete newRow.id;
    let newCode = buildDuplicateProductCode(row.product_code);
    for (let attempt = 0; attempt < 20; attempt++) {
      const taken = await db(T.products).where({ product_code: newCode }).first();
      if (!taken) break;
      newCode = buildDuplicateProductCode(`${row.product_code}#${attempt}`);
    }
    if (await db(T.products).where({ product_code: newCode }).first()) {
      throw new AppError("Could not allocate a unique product code.", StatusCodes.CONFLICT);
    }
    newRow.product_code = newCode;
    newRow.created_at = new Date();
    newRow.updated_at = new Date();
    newRow.deleted_at = null;
    newRow.capacity_threshold_one = legacyNotNullThreshold(newRow.capacity_threshold_one);
    newRow.capacity_threshold_two = legacyNotNullThreshold(newRow.capacity_threshold_two);
    newRow.capacity_threshold_one_increase = legacyNotNullThreshold(newRow.capacity_threshold_one_increase);
    newRow.capacity_threshold_two_increase = legacyNotNullThreshold(newRow.capacity_threshold_two_increase);

    const ins = await db(T.products).insert(newRow);
    const newId = Array.isArray(ins) ? ins[0] : ins;

    const pricing = await loadProductPricing(sid);
    const productLike = {
      rateBands: (pricing.rateBands || []).map((b) => ({
        _id: b._id,
        name: b.name || "",
        dailyRate: Number(b.dailyRate) || 0,
        dayRate: Number(b.dayRate) || 0,
        tiers: (b.tiers || []).map((t) => ({
          name: t.name,
          dailyRate: Number(t.dailyRate) || 0,
          dayRate: Number(t.dayRate) || 0
        }))
      })),
      dateRanges: (pricing.dateRanges || []).map((r) => ({
        dateFrom: r.dateFrom,
        dateTo: r.dateTo,
        monday: r.monday ?? "",
        tuesday: r.tuesday ?? "",
        wednesday: r.wednesday ?? "",
        thursday: r.thursday ?? "",
        friday: r.friday ?? "",
        saturday: r.saturday ?? "",
        sunday: r.sunday ?? ""
      })),
      closeOuts: (pricing.closeOuts || []).map((c) => ({
        closeOutType: c.closeOutType,
        dateFrom: c.dateFrom,
        dateTo: c.dateTo
      })),
      addons: (pricing.addons || []).map((a) => ({
        name: a.name || "",
        price: Number(a.price) || 0,
        description: a.description || "",
        active: a.active !== false
      }))
    };

    await db.transaction(async (trx) => {
      await saveProductPricing(trx, newId, productLike);
    });

    return Product.findById(newId);
  }
};
