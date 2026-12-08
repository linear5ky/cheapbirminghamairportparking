import { getKnex } from "./knex.js";
import { T } from "./tables.js";

const WEEK_DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/**
 * Calendar day as `YYYY-MM-DD` for legacy `tbl_ranges` / close-outs (matches PHP `date("Y-m-d", …)`).
 * Uses the UTC calendar day of an ISO instant so MySQL DATE/DATETIME driver timezone does not shift the day.
 */
function utcYmdFromPricingField(value) {
  if (value == null || value === "") return null;
  if (typeof value === "string") {
    const s = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

/**
 * After band masters are deleted and re-inserted, range weekday columns must reference new ids.
 * `bandMasterRemap` maps old master id → new; values not in `validNewMasterIds` are stale and get `fallbackMasterId`.
 */
function resolveRangeWeekdayMasterId(n, bandMasterRemap, validNewMasterIds, fallbackMasterId) {
  if (!Number.isFinite(n) || n <= 0) return null;
  const resolved = bandMasterRemap.has(n) ? bandMasterRemap.get(n) : n;
  if (validNewMasterIds.has(resolved)) return resolved;
  if (fallbackMasterId != null && validNewMasterIds.has(fallbackMasterId)) return fallbackMasterId;
  return null;
}

/** Legacy `tbl_product_band.name` is int; encode "N+" tiers as 10000 + N. */
export function tierNameToLegacyInt(name) {
  const s = String(name);
  const m = s.match(/^(\d+)\s*\+/);
  if (m) return 10000 + Number(m[1]);
  const n = Number(s);
  if (Number.isFinite(n)) return n;
  return 0;
}

/** MERN tier `name` is always a string (e.g. `"1"` … `"50"`, or `"8+"`). */
export function legacyIntToTierName(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return String(n ?? "").trim() || "0";
  if (v >= 10000) return `${v - 10000}+`;
  return String(v);
}

/**
 * Load MERN-shaped pricing from normalized legacy tables.
 * @param {number|string} productId
 */
export async function loadProductPricing(productId) {
  const pid = Number(productId);
  if (!Number.isFinite(pid)) {
    return { rateBands: [], dateRanges: [], closeOuts: [], addons: [] };
  }
  const db = getKnex();
  const masters = await db(T.productBandMaster).where({ product_id: pid }).orderBy("id", "asc");
  const rateBands = [];
  for (const m of masters) {
    const tiers = await db(T.productBand).where({ master_id: m.id }).orderBy("name", "asc");
    rateBands.push({
      _id: String(m.id),
      name: m.name || "",
      dailyRate: Number(m.daily_rate) || 0,
      dayRate: Number(m.day_rate) || 0,
      tiers: tiers.map((t) => ({
        _id: `tier-${m.id}-${t.name}`,
        name: legacyIntToTierName(t.name),
        dailyRate: Number(t.daily_rate) || 0,
        dayRate: Number(t.day_rate) || 0
      }))
    });
  }

  const rangeRows = await db(T.ranges).where({ product_id: pid }).orderBy("id", "asc");
  const dateRanges = rangeRows.map((r) => {
    const o = {
      _id: String(r.id),
      dateFrom: r.dfrom,
      dateTo: r.dto
    };
    for (const d of WEEK_DAYS) {
      o[d] = r[d] != null && r[d] !== "" ? String(r[d]) : "";
    }
    return o;
  });

  const coRows = await db(T.closeOuts).where({ product_id: pid }).orderBy("id", "asc");
  const closeOuts = coRows.map((c) => ({
    _id: String(c.id),
    closeOutType: Number(c.close_out_type_id) || 0,
    dateFrom: c.close_out_from,
    dateTo: c.close_out_to
  }));

  const adRows = await db(T.productAddons).where({ product_id: pid }).where("addon_status", 1);
  const addons = adRows.map((a) => ({
    _id: String(a.id),
    name: a.addon_name,
    price: Number(a.addon_price) || 0,
    description: a.addon_desc || "",
    active: true
  }));

  return { rateBands, dateRanges, closeOuts, addons };
}

/**
 * Replace legacy pricing rows for a product (transactional).
 * @param {import("knex").Knex.Transaction} trx
 * @param {number|string} productId
 * @param {object} productLike — MERN product fields (rateBands, dateRanges, closeOuts, addons)
 */
export async function saveProductPricing(trx, productId, productLike) {
  const pid = Number(productId);
  if (!Number.isFinite(pid)) return;

  const oldMasterIdsOrdered = await trx(T.productBandMaster)
    .where({ product_id: pid })
    .orderBy("id", "asc")
    .pluck("id");

  const masterIds = await trx(T.productBandMaster).where({ product_id: pid }).pluck("id");
  if (masterIds.length) {
    await trx(T.productBand).whereIn("master_id", masterIds).delete();
    await trx(T.productBandMaster).where({ product_id: pid }).delete();
  }

  const bands = productLike.rateBands || [];
  /** @type {Map<number, number>} */
  const bandMasterRemap = new Map();
  /** @type {number[]} */
  const newMasterIdsOrdered = [];
  for (const b of bands) {
    const ins = await trx(T.productBandMaster).insert({
      product_id: pid,
      name: b.name || "",
      daily_rate: Number(b.dailyRate) || 0,
      day_rate: Number(b.dayRate) || 0
    });
    const masterId = Array.isArray(ins) ? ins[0] : ins;
    newMasterIdsOrdered.push(masterId);
    const rawOld = b._id != null && b._id !== "" ? String(b._id).trim() : "";
    const oldNum = rawOld ? Number(rawOld) : NaN;
    if (Number.isFinite(oldNum) && oldNum > 0) {
      bandMasterRemap.set(oldNum, masterId);
    }
    for (const t of b.tiers || []) {
      await trx(T.productBand).insert({
        master_id: masterId,
        name: tierNameToLegacyInt(t.name),
        daily_rate: Number(t.dailyRate) || 0,
        day_rate: Number(t.dayRate) || 0
      });
    }
  }

  const pairN = Math.min(oldMasterIdsOrdered.length, newMasterIdsOrdered.length);
  for (let i = 0; i < pairN; i++) {
    bandMasterRemap.set(oldMasterIdsOrdered[i], newMasterIdsOrdered[i]);
  }

  const validNewMasterIds = new Set(newMasterIdsOrdered);
  const fallbackMasterId = newMasterIdsOrdered.length ? newMasterIdsOrdered[0] : null;

  await trx(T.ranges).where({ product_id: pid }).delete();
  for (const r of productLike.dateRanges || []) {
    const row = {
      product_id: pid,
      dfrom: utcYmdFromPricingField(r.dateFrom),
      dto: utcYmdFromPricingField(r.dateTo)
    };
    for (const d of WEEK_DAYS) {
      const v = r[d];
      if (v === "" || v == null) {
        row[d] = null;
      } else {
        const n = Number(typeof v === "string" ? v.trim() : v);
        /** Legacy columns are band master ids (integers). Non-numeric values (e.g. stale ObjectIds) must not become NaN. */
        if (!Number.isFinite(n)) {
          row[d] = null;
        } else {
          row[d] = resolveRangeWeekdayMasterId(n, bandMasterRemap, validNewMasterIds, fallbackMasterId);
        }
      }
    }
    await trx(T.ranges).insert(row);
  }

  await trx(T.closeOuts).where({ product_id: pid }).delete();
  for (const c of productLike.closeOuts || []) {
    await trx(T.closeOuts).insert({
      product_id: pid,
      close_out_type_id: Number(c.closeOutType ?? c.closeOutTypeId) || 0,
      close_out_from: utcYmdFromPricingField(c.dateFrom),
      close_out_to: utcYmdFromPricingField(c.dateTo)
    });
  }

  await trx(T.productAddons).where({ product_id: pid }).delete();
  for (const a of productLike.addons || []) {
    if (a.active === false) continue;
    await trx(T.productAddons).insert({
      product_id: pid,
      addon_name: a.name || "",
      addon_price: Number(a.price) || 0,
      addon_desc: a.description || "",
      addon_status: 1
    });
  }
}
