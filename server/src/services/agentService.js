import { StatusCodes } from "http-status-codes";
import { getKnex } from "../db/knex.js";
import { T } from "../db/tables.js";
import { AppError } from "../utils/AppError.js";

const mapRow = (row) =>
  row
    ? {
        _id: String(row.id),
        agent: row.agent || "",
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }
    : null;

export const agentService = {
  async list({ page = 1, limit = 50, search = "" } = {}) {
    const db = getKnex();
    const take = Math.min(Math.max(1, Number(limit) || 50), 500);
    const skip = (Math.max(1, Number(page) || 1) - 1) * take;

    const buildBase = () => {
      let q = db(T.agents);
      if (search.trim()) {
        const esc = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        q = q.where("agent", "like", `%${esc}%`);
      }
      return q;
    };

    const [rows, countRow] = await Promise.all([
      buildBase()
        .select("id", "agent", "created_at", "updated_at")
        .orderBy("agent", "asc")
        .offset(skip)
        .limit(take),
      buildBase().count("* as cnt").first()
    ]);

    return {
      items: rows.map(mapRow),
      total: Number(countRow?.cnt ?? 0),
      page: Number(page),
      limit: take
    };
  },

  async getById(id) {
    const db = getKnex();
    const row = await db(T.agents).where({ id: Number(id) }).first();
    return mapRow(row);
  },

  async create(payload) {
    const name = String(payload.agent || "").trim();
    if (name.length < 2) {
      throw new AppError("Agent name must be at least 2 characters.", StatusCodes.BAD_REQUEST);
    }
    const db = getKnex();
    const ins = await db(T.agents).insert({ agent: name });
    const newId = Array.isArray(ins) ? ins[0] : ins;
    const row = await db(T.agents).where({ id: Number(newId) }).first();
    return mapRow(row);
  },

  async updateById(id, patch) {
    const db = getKnex();
    const existing = await db(T.agents).where({ id: Number(id) }).first();
    if (!existing) return null;
    const name = patch.agent != null ? String(patch.agent).trim() : existing.agent;
    if (String(name).length < 2) {
      throw new AppError("Agent name must be at least 2 characters.", StatusCodes.BAD_REQUEST);
    }
    await db(T.agents).where({ id: Number(id) }).update({ agent: name });
    const row = await db(T.agents).where({ id: Number(id) }).first();
    return mapRow(row);
  },

  async deleteById(id) {
    const db = getKnex();
    const row = await db(T.agents).where({ id: Number(id) }).first();
    if (!row) return null;
    await db(T.agents).where({ id: Number(id) }).delete();
    return mapRow(row);
  }
};
