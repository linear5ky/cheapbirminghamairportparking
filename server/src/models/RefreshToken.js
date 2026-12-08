import crypto from "crypto";
import { getKnex } from "../db/knex.js";
import { applyMongoWhere } from "../db/mongoWhere.js";
import { T } from "../db/tables.js";

const COL = { user: "user_id", tokenHash: "token_hash", expiresAt: "expires_at" };

export const hashRefreshToken = (plain) => crypto.createHash("sha256").update(plain).digest("hex");

const fromRow = (row) =>
  row
    ? {
        _id: String(row.id),
        user: String(row.user_id),
        tokenHash: row.token_hash,
        expiresAt: row.expires_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }
    : null;

export const RefreshToken = {
  async create(data) {
    const db = getKnex();
    const ins = await db(T.refreshTokens).insert({
      user_id: Number(data.user),
      token_hash: data.tokenHash,
      expires_at: data.expiresAt
    });
    const newId = Array.isArray(ins) ? ins[0] : ins;
    const row = await db(T.refreshTokens).where({ id: newId }).first();
    return fromRow(row);
  },

  async findOne(filter) {
    const db = getKnex();
    let q = db(T.refreshTokens);
    applyMongoWhere(q, filter, COL);
    const row = await q.first();
    return fromRow(row);
  },

  async deleteOne(filter) {
    const db = getKnex();
    let q = db(T.refreshTokens);
    applyMongoWhere(q, filter, COL);
    await q.delete();
  },

  /** Sign a user out everywhere (after their password changes). */
  async deleteForUser(userId) {
    const db = getKnex();
    await db(T.refreshTokens).where("user_id", Number(userId)).delete();
  }
};
