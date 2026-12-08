import { StatusCodes } from "http-status-codes";
import { promotionService } from "../services/promotionService.js";
import { clientMessage } from "../utils/AppError.js";

export const promotionController = {
  async list(req, res) {
    const result = await promotionService.list(req.validated.query || {});
    res.status(StatusCodes.OK).json({
      success: true,
      data: result.items,
      total: result.total,
      page: result.page,
      limit: result.limit
    });
  },

  async getById(req, res) {
    const doc = await promotionService.getById(req.validated.params.id);
    if (!doc) return res.status(404).json({ message: "Promotion not found." });
    res.json(doc);
  },

  async create(req, res) {
    try {
      const doc = await promotionService.create(req.validated.body);
      res.status(201).json(doc);
    } catch (err) {
      res.status(err.statusCode === 409 ? 409 : 400).json({ message: clientMessage(err, "Unable to create promotion.") });
    }
  },

  async update(req, res) {
    try {
      const doc = await promotionService.updateById(req.validated.params.id, req.validated.body);
      if (!doc) return res.status(404).json({ message: "Promotion not found." });
      res.json(doc);
    } catch (err) {
      res.status(err.statusCode === 409 ? 409 : 400).json({ message: clientMessage(err, "Unable to update promotion.") });
    }
  },

  async remove(req, res) {
    const doc = await promotionService.deleteById(req.validated.params.id);
    if (!doc) return res.status(404).json({ message: "Promotion not found." });
    res.status(204).send();
  }
};
