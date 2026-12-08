import { getKnex } from "../db/knex.js";
import { applyMongoWhere } from "../db/mongoWhere.js";
import { T } from "../db/tables.js";
import {
  discountTypeToLegacyType,
  legacyPromoTypeToDiscountType
} from "../db/legacyMaps.js";

const COL = {
  code: "code",
  promotionalName: "promotional_name",
  amount: "amount",
  discountType: "type",
  validFrom: "valid_from",
  validTo: "valid_to",
  agent: "agent",
  agentId: "agent_id",
  website: "website"
};

const fromRow = (row) =>
  row
    ? {
        _id: String(row.id),
        code: row.code,
        promotionalName: row.promotional_name,
        amount: row.amount,
        discountType: legacyPromoTypeToDiscountType(row.type),
        validFrom: row.valid_from,
        validTo: row.valid_to,
        agent: row.agent || "",
        agentId: row.agent_id ?? 0,
        website: row.website || "",
        createdAt: row.created_at,
        updatedAt: row.created_at
      }
    : null;

/** Shared WHERE clause for promotion lists and counts (matches PromoQuery filter rules). */
function buildFilteredPromotionQuery(db, filt) {
  const f = { ...filt };
  let q = db(T.promotions);
  if (f.discountType) {
    f.type = discountTypeToLegacyType(f.discountType);
    delete f.discountType;
  }
  applyMongoWhere(q, f, COL);
  return q;
}

class PromotionDoc {
  constructor(row) {
    Object.assign(this, fromRow(row));
  }

  toObject() {
    return { ...this };
  }

  toJSON() {
    return this.toObject();
  }

  async save() {
    const db = getKnex();
    await db(T.promotions)
      .where({ id: Number(this._id) })
      .update({
        code: this.code,
        promotional_name: this.promotionalName,
        amount: this.amount,
        type: discountTypeToLegacyType(this.discountType),
        valid_from: this.validFrom,
        valid_to: this.validTo,
        agent: this.agent,
        agent_id: Number(this.agentId) || 0,
        website: this.website
      });
    const fresh = await db(T.promotions).where({ id: Number(this._id) }).first();
    Object.assign(this, fromRow(fresh));
  }
}

class PromoQuery {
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
    const filt = { ...this.filter };
    let q = buildFilteredPromotionQuery(db, filt);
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
    if (this._lean) return rows.map((r) => fromRow(r));
    return rows.map((r) => new PromotionDoc(r));
  }
}

const dupErr = (err) => {
  if (err && err.code === "ER_DUP_ENTRY") {
    const e = new Error("Duplicate");
    e.code = 11000;
    return e;
  }
  return err;
};

export const Promotion = {
  find(filter = {}) {
    return new PromoQuery(filter);
  },

  async countDocuments(filter = {}) {
    const db = getKnex();
    const row = await buildFilteredPromotionQuery(db, { ...filter }).count("* as cnt").first();
    return Number(row?.cnt ?? 0);
  },

  findById(id) {
    const ctx = { lean: false };
    return {
      lean() {
        ctx.lean = true;
        return this;
      },
      then(onF, onR) {
        return (async () => {
          const db = getKnex();
          const row = await db(T.promotions).where({ id: Number(id) }).first();
          if (!row) return null;
          if (ctx.lean) return fromRow(row);
          return new PromotionDoc(row);
        })().then(onF, onR);
      }
    };
  },

  findOne(filter) {
    const q = new PromoQuery(filter);
    q._limit = 1;
    return {
      lean() {
        q._lean = true;
        return this;
      },
      then(onF, onR) {
        return q.exec().then((rows) => onF(rows[0] ?? null), onR);
      }
    };
  },

  async create(data) {
    const db = getKnex();
    try {
      const ins = await db(T.promotions).insert({
        code: data.code,
        promotional_name: data.promotionalName,
        amount: data.amount,
        type: discountTypeToLegacyType(data.discountType || "percent"),
        valid_from: data.validFrom,
        valid_to: data.validTo,
        agent: data.agent ?? "",
        agent_id: Number(data.agentId) || 0,
        website: data.website ?? "default"
      });
      const newId = Array.isArray(ins) ? ins[0] : ins;
      const row = await db(T.promotions).where({ id: newId }).first();
      return new PromotionDoc(row);
    } catch (err) {
      throw dupErr(err);
    }
  },

  async findByIdAndDelete(id) {
    const db = getKnex();
    const row = await db(T.promotions).where({ id: Number(id) }).first();
    if (!row) return null;
    await db(T.promotions).where({ id: Number(id) }).delete();
    return new PromotionDoc(row);
  }
};
