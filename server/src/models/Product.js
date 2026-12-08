import { getKnex } from "../db/knex.js";
import {
  legacyProductTypeToMernParking,
  mernParkingTypeToLegacyProductType
} from "../db/legacyMaps.js";
import { applyMongoWhere } from "../db/mongoWhere.js";
import { T } from "../db/tables.js";
import { loadProductPricing, saveProductPricing } from "../db/productPricingLegacy.js";
import { newObjectId } from "../lib/objectId.js";

const COL = {
  code: "product_code",
  supplierCode: "parent",
  exclusiveWebsiteId: "exclusive_to_website_id",
  name: "name",
  airport: "airport",
  location: "address",
  parkingType: "product_type",
  capacity: "capacity",
  adjustPricesByCapacity: "adjust_prices_by_capacity",
  capacityThresholdOne: "capacity_threshold_one",
  capacityThresholdTwo: "capacity_threshold_two",
  capacityThresholdOneIncrease: "capacity_threshold_one_increase",
  capacityThresholdTwoIncrease: "capacity_threshold_two_increase",
  linkedProductCode: "linked_product_code",
  linkedPriceAmount: "linked_price",
  dailyRate: "score_price"
};

const ensurePricingIds = (productLike) => {
  const bands = productLike.rateBands || [];
  for (const b of bands) {
    if (!b._id) b._id = newObjectId();
    for (const t of b.tiers || []) {
      if (!t._id) t._id = newObjectId();
    }
  }
  for (const r of productLike.dateRanges || []) {
    if (!r._id) r._id = newObjectId();
  }
  for (const c of productLike.closeOuts || []) {
    if (!c._id) c._id = newObjectId();
  }
  for (const a of productLike.addons || []) {
    if (!a._id) a._id = newObjectId();
  }
};

/** Legacy `tbl_products` keeps capacity threshold columns NOT NULL; `0` means “not configured”. */
const legacyThresholdNum = (v) => {
  if (v === null || v === undefined || v === "") return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const fromBaseRow = (row) =>
  row
    ? {
        _id: String(row.id),
        code: (row.product_code || "").trim(),
        supplierCode: (row.parent || "").trim().toUpperCase(),
        name: row.name,
        airport: row.airport,
        addressLine: String(row.address || "").trim(),
        postcode: String(row.postcode || "").trim(),
        location: [row.address, row.postcode].filter(Boolean).join(", ").trim() || "",
        telephone: String(row.telephone || "").trim(),
        latitude: String(row.latitude || "").trim(),
        longitude: String(row.longitude || "").trim(),
        logo: String(row.logo || "").trim(),
        operatorId:
          row.operator_id != null && Number(row.operator_id) > 0 ? String(row.operator_id) : "",
        exclusiveWebsiteId:
          row.exclusive_to_website_id != null && Number(row.exclusive_to_website_id) > 0
            ? String(row.exclusive_to_website_id)
            : "*",
        distanceMiles: row.distance_miles != null && row.distance_miles !== "" ? String(row.distance_miles) : "",
        transferTime: row.transfer_time != null && row.transfer_time !== "" ? String(row.transfer_time) : "",
        parkingType: legacyProductTypeToMernParking(row.product_type),
        noticePeriod: row.notice_period != null && row.notice_period !== "" ? String(row.notice_period) : "",
        openingTime: String(row.opening_time || "").trim() || "0247",
        closingTime: String(row.closing_time || "").trim() || "0247",
        commission: row.commission != null && row.commission !== "" ? String(row.commission) : "",
        linkedProductCode: row.linked_product_code || "",
        linkedPriceAmount: row.linked_price != null ? Number(row.linked_price) : 0,
        getLimiterTime: String(row.get_limiter_time || "").trim(),
        directions: String(row.directions || "").trim(),
        introduction: String(row.introduction || "").trim(),
        information: String(row.information || "").trim(),
        securityMeasures: String(row.security_measures || "").trim(),
        arrivalProcedures: String(row.arrival_procedures || "").trim(),
        departureProcedures: String(row.departure_procedures || "").trim(),
        disabledFacilities: String(row.disabled_facilities || "").trim(),
        transfers: String(row.transfers || "").trim(),
        dailyRate: row.score_price != null ? Number(row.score_price) : 0,
        scoreAccessibility: row.score_accessibility != null ? Number(row.score_accessibility) : 0,
        scoreEfficiency: row.score_efficiency != null ? Number(row.score_efficiency) : 0,
        scoreSecurity: row.score_security != null ? Number(row.score_security) : 0,
        usefulInformation: String(row.useful_information || "").trim(),
        driverContact: String(row.driver_contact || "").trim(),
        parkingFacilityContact: String(row.parking_facility_contact || "").trim(),
        whatToDoWhenYouArrive: String(row.what_to_do_when_you_arrive || "").trim(),
        whatToDoWhenYouReturn: String(row.what_to_do_when_you_return || "").trim(),
        securityInformation: String(row.security_information || "").trim(),
        capacity: row.capacity ?? 0,
        adjustPricesByCapacity: row.adjust_prices_by_capacity ?? 0,
        capacityThresholdOne: row.capacity_threshold_one,
        capacityThresholdTwo: row.capacity_threshold_two,
        capacityThresholdOneIncrease: row.capacity_threshold_one_increase,
        capacityThresholdTwoIncrease: row.capacity_threshold_two_increase,
        linkedOperator: null,
        status: row.deleted_at ? "inactive" : "active",
        features: [],
        cancellationPolicy: "",
        rateBands: [],
        dateRanges: [],
        closeOuts: [],
        addons: [],
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }
    : null;

async function mergeProductRow(row) {
  if (!row) return null;
  const base = fromBaseRow(row);
  const pricing = await loadProductPricing(row.id);
  return {
    ...base,
    rateBands: pricing.rateBands,
    dateRanges: pricing.dateRanges.map((r) => ({
      ...r,
      dateFrom: r.dateFrom ? new Date(r.dateFrom) : r.dateFrom,
      dateTo: r.dateTo ? new Date(r.dateTo) : r.dateTo
    })),
    closeOuts: pricing.closeOuts.map((c) => ({
      ...c,
      dateFrom: c.dateFrom ? new Date(c.dateFrom) : c.dateFrom,
      dateTo: c.dateTo ? new Date(c.dateTo) : c.dateTo
    })),
    addons: pricing.addons
  };
}

/** Default: only non-deleted products (legacy `deleted_at` IS NULL). */
const applyProductScope = (q, filter) => {
  const filt = { ...filter };
  if (filt.status === "inactive") {
    q.whereNotNull("deleted_at");
    delete filt.status;
  } else if (filt.status === "active") {
    q.whereNull("deleted_at");
    delete filt.status;
  } else if (!("status" in filt)) {
    q.whereNull("deleted_at");
  }
  return filt;
};

const toUpdateRow = (p) => {
  const addr = String(p.addressLine ?? p.location ?? "").trim();
  const pc = String(p.postcode || "").trim();
  const opId = p.operatorId;
  const exWeb = p.exclusiveWebsiteId;
  return {
    parent: (p.supplierCode || "").trim().toUpperCase(),
    name: p.name,
    telephone: String(p.telephone || "").trim(),
    address: addr,
    postcode: pc,
    airport: String(p.airport || "").trim(),
    latitude: String(p.latitude || "").trim(),
    longitude: String(p.longitude || "").trim(),
    logo: String(p.logo || "").trim(),
    distance_miles: p.distanceMiles != null && p.distanceMiles !== "" ? String(p.distanceMiles) : "",
    transfer_time: p.transferTime != null && p.transferTime !== "" ? String(p.transferTime) : "",
    product_type: mernParkingTypeToLegacyProductType(p.parkingType),
    notice_period: p.noticePeriod != null && p.noticePeriod !== "" ? String(p.noticePeriod) : "",
    opening_time: String(p.openingTime || "").trim(),
    closing_time: String(p.closingTime || "").trim(),
    commission: p.commission != null && p.commission !== "" ? String(p.commission) : "",
    exclusive_to_website_id:
      exWeb == null || exWeb === "" || exWeb === "*" ? 0 : Math.max(0, Number(exWeb)) || 0,
    operator_id: opId == null || opId === "" || opId === "*" ? 0 : Math.max(0, Number(opId)) || 0,
    directions: String(p.directions || "").trim(),
    introduction: String(p.introduction || "").trim(),
    information: String(p.information || "").trim(),
    security_measures: String(p.securityMeasures || "").trim(),
    arrival_procedures: String(p.arrivalProcedures || "").trim(),
    departure_procedures: String(p.departureProcedures || "").trim(),
    disabled_facilities: String(p.disabledFacilities || "").trim(),
    transfers: String(p.transfers || "").trim(),
    score_price: Number(p.dailyRate) || 0,
    score_accessibility: Number(p.scoreAccessibility) || 0,
    score_efficiency: Number(p.scoreEfficiency) || 0,
    score_security: Number(p.scoreSecurity) || 0,
    useful_information: String(p.usefulInformation || "").trim(),
    driver_contact: String(p.driverContact || "").trim(),
    parking_facility_contact: String(p.parkingFacilityContact || "").trim(),
    what_to_do_when_you_arrive: String(p.whatToDoWhenYouArrive || "").trim(),
    what_to_do_when_you_return: String(p.whatToDoWhenYouReturn || "").trim(),
    security_information: String(p.securityInformation || "").trim(),
    get_limiter_time: String(p.getLimiterTime || "").trim(),
    capacity: p.capacity ?? 0,
    adjust_prices_by_capacity: Number(p.adjustPricesByCapacity) || 0,
    capacity_threshold_one: legacyThresholdNum(p.capacityThresholdOne),
    capacity_threshold_two: legacyThresholdNum(p.capacityThresholdTwo),
    capacity_threshold_one_increase: legacyThresholdNum(p.capacityThresholdOneIncrease),
    capacity_threshold_two_increase: legacyThresholdNum(p.capacityThresholdTwoIncrease),
    linked_product_code: String(p.linkedProductCode || "").trim(),
    linked_price: Number(p.linkedPriceAmount) || 0,
    deleted_at: p.status === "inactive" ? new Date() : null,
    updated_at: new Date()
  };
};

class ProductDoc {
  constructor(merged) {
    Object.assign(this, merged);
  }

  markModified() {}

  toObject() {
    return { ...this };
  }

  toJSON() {
    return this.toObject();
  }

  async save() {
    ensurePricingIds(this);
    const db = getKnex();
    await db.transaction(async (trx) => {
      await trx(T.products).where({ id: Number(this._id) }).update(toUpdateRow(this));
      await saveProductPricing(trx, this._id, this);
    });
    const fresh = await db(T.products).where({ id: Number(this._id) }).first();
    const merged = await mergeProductRow(fresh);
    Object.assign(this, merged);
  }
}

class ProductQuery {
  constructor(filter = {}) {
    this.filter = { ...filter };
    this._sort = null;
    this._lean = false;
    this._skip = 0;
    this._limit = null;
  }

  sort(spec) {
    this._sort = spec;
    return this;
  }

  skip(n) {
    this._skip = Math.max(0, Number(n) || 0);
    return this;
  }

  limit(n) {
    const v = Number(n);
    this._limit = Number.isFinite(v) && v >= 0 ? v : null;
    return this;
  }

  lean() {
    this._lean = true;
    return this;
  }

  then(onF, onR) {
    return this.exec().then(onF, onR);
  }

  async exec() {
    const db = getKnex();
    let q = db(T.products);
    const filt = applyProductScope(q, this.filter);
    applyMongoWhere(q, filt, COL);
    if (this._sort) {
      for (const [k, dir] of Object.entries(this._sort)) {
        const col =
          COL[k] || k.replace(/([A-Z])/g, "_$1").toLowerCase().replace(/^_/, "");
        q = q.orderBy(col, dir === -1 || dir === "desc" ? "desc" : "asc");
      }
    }
    if (this._skip) q = q.offset(this._skip);
    if (this._limit != null) q = q.limit(this._limit);
    const rows = await q;
    const merged = await Promise.all(rows.map((r) => mergeProductRow(r)));
    if (this._lean) return merged;
    return merged.map((m) => new ProductDoc(m));
  }
}

const findOneQuery = (filter) => {
  const ctx = { filter, lean: false };
  const api = {
    lean() {
      ctx.lean = true;
      return api;
    },
    then(onF, onR) {
      return (async () => {
        const db = getKnex();
        let qb = db(T.products);
        const filt = applyProductScope(qb, ctx.filter);
        applyMongoWhere(qb, filt, COL);
        const row = await qb.first();
        if (!row) return null;
        const merged = await mergeProductRow(row);
        if (ctx.lean) return merged;
        return new ProductDoc(merged);
      })().then(onF, onR);
    }
  };
  return api;
};

const dupErr = (err) => {
  if (err && err.code === "ER_DUP_ENTRY") {
    const e = new Error("Duplicate");
    e.code = 11000;
    return e;
  }
  return err;
};

export const Product = {
  find(filter = {}) {
    return new ProductQuery(filter);
  },

  findById(id) {
    return {
      then(onF, onR) {
        return this.exec().then(onF, onR);
      },
      async exec() {
        const db = getKnex();
        const row = await db(T.products).where({ id: Number(id) }).first();
        if (!row) return null;
        const merged = await mergeProductRow(row);
        return new ProductDoc(merged);
      }
    };
  },

  findOne(filter) {
    return findOneQuery(filter);
  },

  async countDocuments(filter = {}) {
    const db = getKnex();
    let q = db(T.products);
    const filt = applyProductScope(q, filter);
    applyMongoWhere(q, filt, COL);
    const [r] = await q.count("* as cnt");
    return Number(r?.cnt ?? 0);
  },

  /** @param {Record<string, unknown>} filter */
  async pluckIds(filter) {
    if (filter?.linkedOperator) {
      return [];
    }
    const db = getKnex();
    let q = db(T.products).select("id");
    const filt = applyProductScope(q, filter);
    applyMongoWhere(q, filt, COL);
    const rows = await q;
    return rows.map((x) => String(x.id));
  },

  async create(data) {
    const db = getKnex();
    const p = {
      ...data,
      rateBands: data.rateBands || [],
      dateRanges: data.dateRanges || [],
      closeOuts: data.closeOuts || [],
      addons: data.addons || [],
      features: data.features || []
    };
    ensurePricingIds(p);
    const now = new Date();
    const addr = String(data.location || data.addressLine || "").trim();
    const pc = String(data.postcode || "").trim();
    const opId = data.operatorId;
    const exWeb = data.exclusiveWebsiteId;
    const row = {
      product_code: String(data.code).trim(),
      parent: String(data.supplierCode || "")
        .trim()
        .toUpperCase(),
      name: data.name,
      telephone: String(data.telephone || "").trim(),
      address: addr,
      postcode: pc,
      airport: String(data.airport || "").trim(),
      latitude: String(data.latitude || "").trim(),
      longitude: String(data.longitude || "").trim(),
      logo: String(data.logo || "").trim(),
      distance_miles: data.distanceMiles != null && data.distanceMiles !== "" ? String(data.distanceMiles) : "",
      transfer_time: data.transferTime != null && data.transferTime !== "" ? String(data.transferTime) : "",
      product_type: mernParkingTypeToLegacyProductType(data.parkingType),
      notice_period: data.noticePeriod != null && data.noticePeriod !== "" ? String(data.noticePeriod) : "",
      opening_time: String(data.openingTime || "").trim(),
      closing_time: String(data.closingTime || "").trim(),
      commission: data.commission != null && data.commission !== "" ? String(data.commission) : "",
      exclusive_to_website_id:
        exWeb == null || exWeb === "" || exWeb === "*"
          ? 0
          : Math.max(0, Number(exWeb)) || 0,
      operator_id:
        opId == null || opId === "" || opId === "*"
          ? 0
          : Math.max(0, Number(opId)) || 0,
      directions: String(data.directions || "").trim(),
      introduction: String(data.introduction || "").trim(),
      information: String(data.information || "").trim(),
      security_measures: String(data.securityMeasures || "").trim(),
      arrival_procedures: String(data.arrivalProcedures || "").trim(),
      departure_procedures: String(data.departureProcedures || "").trim(),
      disabled_facilities: String(data.disabledFacilities || "").trim(),
      transfers: String(data.transfers || "").trim(),
      score_price: Number(data.dailyRate) || 0,
      score_accessibility: Number(data.scoreAccessibility) || 0,
      score_efficiency: Number(data.scoreEfficiency) || 0,
      score_security: Number(data.scoreSecurity) || 0,
      useful_information: String(data.usefulInformation || "").trim(),
      driver_contact: String(data.driverContact || "").trim(),
      parking_facility_contact: String(data.parkingFacilityContact || "").trim(),
      what_to_do_when_you_arrive: String(data.whatToDoWhenYouArrive || "").trim(),
      what_to_do_when_you_return: String(data.whatToDoWhenYouReturn || "").trim(),
      security_information: String(data.securityInformation || "").trim(),
      get_limiter_time: String(data.getLimiterTime || "").trim(),
      capacity: data.capacity ?? 0,
      adjust_prices_by_capacity: Number(data.adjustPricesByCapacity) || 0,
      capacity_threshold_one: legacyThresholdNum(data.capacityThresholdOne),
      capacity_threshold_two: legacyThresholdNum(data.capacityThresholdTwo),
      capacity_threshold_one_increase: legacyThresholdNum(data.capacityThresholdOneIncrease),
      capacity_threshold_two_increase: legacyThresholdNum(data.capacityThresholdTwoIncrease),
      linked_product_code: String(data.linkedProductCode || "").trim(),
      linked_price: Number(data.linkedPriceAmount) || 0,
      deleted_at: data.status === "inactive" ? now : null,
      created_at: now,
      updated_at: now
    };
    try {
      const ins = await db(T.products).insert(row);
      const newId = Array.isArray(ins) ? ins[0] : ins;
      await db.transaction(async (trx) => {
        await saveProductPricing(trx, newId, p);
      });
      const created = await db(T.products).where({ id: newId }).first();
      const merged = await mergeProductRow(created);
      return new ProductDoc(merged);
    } catch (err) {
      throw dupErr(err);
    }
  },

  async insertMany(items) {
    const out = [];
    for (const it of items) {
      out.push(await this.create(it));
    }
    return out;
  },

  async updateMany(filter, update) {
    const set = update.$set || update;
    const db = getKnex();
    let q = db(T.products);
    const filt = applyProductScope(q, filter);
    applyMongoWhere(q, filt, COL);
    const patch = {};
    if ("supplierCode" in set) patch.parent = String(set.supplierCode).trim().toUpperCase();
    if (Object.keys(patch).length === 0) return { modifiedCount: 0 };
    const n = await q.update(patch);
    return { modifiedCount: n };
  }
};
