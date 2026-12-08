import { StatusCodes } from "http-status-codes";
import { Operator } from "../models/Operator.js";
import { AppError } from "../utils/AppError.js";

export const operatorService = {
  async list({ page = 1, limit = 20, search = "", activeOnly = false }) {
    const q = {};
    if (activeOnly) q.status = "active";
    if (search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      q.$or = [{ description: rx }, { parked: rx }, { getLimiterTime: rx }];
    }
    const skip = (Number(page) - 1) * Number(limit);
    const take = Math.min(Number(limit) || 20, 100);
    const [items, total] = await Promise.all([
      Operator.find(q).sort({ description: 1 }).skip(skip).limit(take),
      Operator.countDocuments(q)
    ]);
    return { items, total, page: Number(page), limit: take };
  },

  async getById(id) {
    const op = await Operator.findById(id);
    if (!op) {
      throw new AppError("Operator not found", StatusCodes.NOT_FOUND);
    }
    return op;
  },

  async create(payload) {
    return Operator.create(payload);
  },

  async update(id, payload) {
    const op = await Operator.findById(id);
    if (!op) {
      throw new AppError("Operator not found", StatusCodes.NOT_FOUND);
    }
    Object.assign(op, payload);
    await op.save();
    return Operator.findById(id);
  },

  async remove(id) {
    const result = await Operator.deleteOne({ _id: id });
    if (result.deletedCount === 0) {
      throw new AppError("Operator not found", StatusCodes.NOT_FOUND);
    }
  }
};
