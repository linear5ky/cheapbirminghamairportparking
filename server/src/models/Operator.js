import { getKnex } from "../db/knex.js";
import { applyMongoWhere } from "../db/mongoWhere.js";
import { T } from "../db/tables.js";

const COL = {
  description: "description",
  parked: "parked",
  capacity: "capacity",
  status: "status",
  getLimiterTime: "get_limiter_time"
};

const fromRow = (row) =>
  row
    ? {
        _id: String(row.id),
        description: row.description,
        parked: row.parked || "",
        capacity: row.capacity,
        status: row.status,
        getLimiterTime: row.get_limiter_time || "",
        createdAt: row.created_at,
        updatedAt: row.changed_at || row.created_at
      }
    : null;

class OperatorDoc {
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
    await db(T.operators)
      .where({ id: Number(this._id) })
      .update({
        description: this.description,
        parked: this.parked,
        capacity: this.capacity,
        status: this.status,
        get_limiter_time: this.getLimiterTime,
        changed_at: new Date()
      });
    const fresh = await db(T.operators).where({ id: Number(this._id) }).first();
    Object.assign(this, fromRow(fresh));
  }
}

class OpQuery {
  constructor(filter = {}) {
    this.filter = { ...filter };
    this._sort = null;
    this._skip = 0;
    this._limit = null;
    this._lean = false;
  }

  sort(spec) {
    this._sort = spec;
    return this;
  }

  skip(n) {
    this._skip = n;
    return this;
  }

  limit(n) {
    this._limit = n;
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
    let q = db(T.operators);
    applyMongoWhere(q, this.filter, COL);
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
    return rows.map((r) => new OperatorDoc(r));
  }
}

export const Operator = {
  find(filter = {}) {
    return new OpQuery(filter);
  },

  findById(id) {
    const o = { lean: false };
    return {
      lean() {
        o.lean = true;
        return this;
      },
      then(onF, onR) {
        return this.exec().then(onF, onR);
      },
      async exec() {
        const db = getKnex();
        const row = await db(T.operators).where({ id: Number(id) }).first();
        if (!row) return null;
        return o.lean ? fromRow(row) : new OperatorDoc(row);
      }
    };
  },

  async countDocuments(filter = {}) {
    const db = getKnex();
    let q = db(T.operators);
    applyMongoWhere(q, filter, COL);
    const [r] = await q.count("* as cnt");
    return Number(r?.cnt ?? 0);
  },

  async create(payload) {
    const db = getKnex();
    const ins = await db(T.operators).insert({
      description: payload.description,
      parked: payload.parked ?? "",
      capacity: payload.capacity != null ? String(payload.capacity) : null,
      status: payload.status || "active",
      get_limiter_time: payload.getLimiterTime ?? ""
    });
    const newId = Array.isArray(ins) ? ins[0] : ins;
    const row = await db(T.operators).where({ id: newId }).first();
    return new OperatorDoc(row);
  },

  async insertMany(items) {
    const out = [];
    for (const payload of items) {
      out.push(await this.create(payload));
    }
    return out;
  },

  async deleteOne(filter) {
    const db = getKnex();
    let q = db(T.operators);
    applyMongoWhere(q, filter, COL);
    const n = await q.delete();
    return { deletedCount: n };
  }
};
