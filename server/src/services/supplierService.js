import { StatusCodes } from "http-status-codes";
import { Product } from "../models/Product.js";
import { Supplier } from "../models/Supplier.js";
import { AppError } from "../utils/AppError.js";
import { getKnex } from "../db/knex.js";
import { T } from "../db/tables.js";
import { generateSupplierAccessToken } from "../utils/supplierToken.js";

const normalizeCode = (code) => String(code).trim().toUpperCase();

export const supplierService = {
  async list({ page = 1, limit = 20, search = "" }) {
    const q = {};
    if (search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      q.$or = [{ name: rx }, { code: rx }];
    }
    const skip = (Number(page) - 1) * Number(limit);
    const take = Math.min(Number(limit) || 20, 100);
    const [raw, total] = await Promise.all([
      Supplier.find(q).sort({ name: 1 }).skip(skip).limit(take).select("+accessToken").lean(),
      Supplier.countDocuments(q)
    ]);

    const codes = raw.map((s) => s.code);
    const db = getKnex();
    const counts =
      codes.length === 0
        ? []
        : await db(T.products)
            .whereIn("parent", codes)
            .select("parent as _id")
            .count("* as n")
            .groupBy("parent");
    const countByCode = Object.fromEntries(counts.map((c) => [c._id, Number(c.n || 0)]));

    const data = raw.map((s) => {
      const { accessToken, ...rest } = s;
      return {
        ...rest,
        linkedProductCount: countByCode[s.code] || 0,
        hasApiToken: Boolean(accessToken)
      };
    });

    return { items: data, total, page: Number(page), limit: take };
  },

  async getById(id, { includeToken = false } = {}) {
    const s = await Supplier.findById(id).select("+accessToken").lean();
    if (!s) {
      throw new AppError("Supplier not found", StatusCodes.NOT_FOUND);
    }
    const linkedProductCount = await Product.countDocuments({ supplierCode: s.code });
    const { accessToken, ...rest } = s;
    const out = { ...rest, linkedProductCount, hasApiToken: Boolean(accessToken) };
    if (includeToken) {
      out.accessToken = accessToken;
    }
    return out;
  },

  async create(payload) {
    const code = normalizeCode(payload.code);
    const existing = await Supplier.findOne({ code });
    if (existing) {
      throw new AppError("Supplier code already in use", StatusCodes.CONFLICT);
    }
    const accessToken = generateSupplierAccessToken(42);
    const doc = await Supplier.create({
      name: payload.name.trim(),
      code,
      status: payload.status || "active",
      accessToken
    });
    return {
      supplier: await this.getById(doc._id, { includeToken: false }),
      plaintextAccessToken: accessToken
    };
  },

  async update(id, payload) {
    const s = await Supplier.findById(id);
    if (!s) {
      throw new AppError("Supplier not found", StatusCodes.NOT_FOUND);
    }
    const prevCode = s.code;
    if (payload.name !== undefined) s.name = payload.name.trim();
    if (payload.status !== undefined) s.status = payload.status;
    if (payload.code !== undefined) {
      const next = normalizeCode(payload.code);
      if (next !== s.code) {
        const clash = await Supplier.findOne({ code: next, _id: { $ne: s._id } });
        if (clash) {
          throw new AppError("Supplier code already in use", StatusCodes.CONFLICT);
        }
        await Product.updateMany({ supplierCode: prevCode }, { $set: { supplierCode: next } });
        s.code = next;
      }
    }
    await s.save();
    return this.getById(id, { includeToken: false });
  },

  async remove(id) {
    const s = await Supplier.findById(id);
    if (!s) {
      throw new AppError("Supplier not found", StatusCodes.NOT_FOUND);
    }
    const n = await Product.countDocuments({ supplierCode: s.code });
    if (n > 0) {
      throw new AppError(
        `Cannot delete supplier: ${n} product(s) still use supplier code ${s.code}. Unlink or reassign them first.`,
        StatusCodes.BAD_REQUEST
      );
    }
    await Supplier.deleteOne({ _id: id });
  },

  async regenerateAccessToken(id) {
    const s = await Supplier.findById(id).select("+accessToken");
    if (!s) {
      throw new AppError("Supplier not found", StatusCodes.NOT_FOUND);
    }
    const plaintextAccessToken = generateSupplierAccessToken(42);
    s.accessToken = plaintextAccessToken;
    await s.save();
    return { supplierId: s._id, plaintextAccessToken };
  }
};
