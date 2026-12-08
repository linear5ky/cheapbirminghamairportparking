import { Promotion } from "../models/Promotion.js";
import { getKnex } from "../db/knex.js";
import { T } from "../db/tables.js";
import { AppError } from "../utils/AppError.js";
import { StatusCodes } from "http-status-codes";

const codeRegex = /^[A-Za-z0-9_-]{2,48}$/;

const startOfUtcDay = (d) => {
  const x = new Date(d);
  x.setUTCHours(0, 0, 0, 0);
  return x;
};

const endOfUtcDay = (d) => {
  const x = new Date(d);
  x.setUTCHours(23, 59, 59, 999);
  return x;
};

const normalizeCode = (raw) => String(raw || "").trim().toUpperCase();

const usageCountsByCodes = async (codes) => {
  const clean = [...new Set(codes.filter((c) => c != null && String(c).trim() !== ""))];
  if (!clean.length) return new Map();
  const db = getKnex();
  const rows = await db(T.bookings)
    .whereIn("promocode", clean)
    .select("promocode")
    .count("* as count")
    .groupBy("promocode");
  const map = new Map();
  rows.forEach((row) => map.set(row.promocode, Number(row.count || 0)));
  return map;
};

export const promotionService = {
  async list(filters = {}) {
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(Number(filters.limit) || 10, 100);
    const skip = (page - 1) * limit;

    const query = {};
    if (filters.code?.trim()) {
      query.code = new RegExp(
        `^${filters.code.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        "i"
      );
    }
    if (filters.agent?.trim()) query.agent = filters.agent.trim();
    if (filters.agentId?.trim()) query.agentId = filters.agentId.trim();
    if (filters.website?.trim()) query.website = filters.website.trim();

    const now = new Date();
    if (filters.validActive === "true") {
      query.validFrom = { $lte: now };
      query.validTo = { $gte: now };
    }

    if (filters.createdFrom || filters.createdTo) {
      query.createdAt = {};
      if (filters.createdFrom) query.createdAt.$gte = new Date(filters.createdFrom);
      if (filters.createdTo) {
        const end = new Date(filters.createdTo);
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }

    const [promotions, total] = await Promise.all([
      Promotion.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Promotion.countDocuments(query)
    ]);
    const codes = promotions.map((p) => p.code);
    const usage = await usageCountsByCodes(codes);
    const items = promotions.map((p) => ({
      ...p,
      bookingUsageCount: usage.get(p.code) || 0
    }));
    return { items, total, page, limit };
  },

  async getById(id) {
    const doc = await Promotion.findById(id).lean();
    if (!doc) return null;
    const usage = await usageCountsByCodes([doc.code]);
    return { ...doc, bookingUsageCount: usage.get(doc.code) || 0 };
  },

  async create(payload) {
    const code = normalizeCode(payload.code);
    if (!codeRegex.test(code)) {
      throw new Error("Invalid promotion code (2–48 letters, digits, hyphen, underscore).");
    }
    const vf = startOfUtcDay(payload.validFrom);
    const vt = endOfUtcDay(payload.validTo);
    if (vt < vf) {
      throw new Error("validTo must be on or after validFrom.");
    }
    try {
      return await Promotion.create({
        code,
        promotionalName: String(payload.promotionalName).trim(),
        amount: Number(payload.amount),
        discountType: payload.discountType === "fixed" ? "fixed" : "percent",
        validFrom: vf,
        validTo: vt,
        agent: String(payload.agent || "").trim(),
        agentId: String(payload.agentId || "").trim(),
        website: String(payload.website || "").trim()
      });
    } catch (err) {
      if (err.code === 11000) throw new AppError("Promotion code already exists.", StatusCodes.CONFLICT);
      throw err;
    }
  },

  async updateById(id, patch) {
    const doc = await Promotion.findById(id);
    if (!doc) return null;
    const data = { ...patch };
    if ("code" in data && data.code != null) {
      const code = normalizeCode(data.code);
      if (!codeRegex.test(code)) {
        throw new Error("Invalid promotion code (2–48 letters, digits, hyphen, underscore).");
      }
      data.code = code;
    }
    if (data.promotionalName != null) data.promotionalName = String(data.promotionalName).trim();
    if (data.amount != null) data.amount = Number(data.amount);
    if (data.discountType != null) data.discountType = data.discountType === "fixed" ? "fixed" : "percent";
    if (data.validFrom != null) data.validFrom = startOfUtcDay(data.validFrom);
    if (data.validTo != null) data.validTo = endOfUtcDay(data.validTo);
    if (data.agent != null) data.agent = String(data.agent).trim();
    if (data.agentId != null) data.agentId = String(data.agentId).trim();
    if (data.website != null) data.website = String(data.website).trim();

    const validFrom = data.validFrom != null ? data.validFrom : doc.validFrom;
    const validTo = data.validTo != null ? data.validTo : doc.validTo;
    if (validTo < validFrom) throw new Error("validTo must be on or after validFrom.");

    Object.assign(doc, data);
    try {
      await doc.save();
    } catch (err) {
      if (err.code === 11000) throw new AppError("Promotion code already exists.", StatusCodes.CONFLICT);
      throw err;
    }
    return doc;
  },

  async deleteById(id) {
    const doc = await Promotion.findByIdAndDelete(id);
    return doc;
  }
};
