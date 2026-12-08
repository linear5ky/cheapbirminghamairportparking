import { getKnex } from "../db/knex.js";
import { applyMongoWhere } from "../db/mongoWhere.js";
import { T } from "../db/tables.js";

const COL = {
  name: "name",
  code: "code",
  status: "status",
  accessToken: "access_token"
};

const legacyStatusToMern = (n) => (Number(n) === 1 ? "active" : "inactive");
const mernStatusToLegacy = (s) => (String(s) === "active" ? 1 : 0);

const fromRow = (row) =>
  row
    ? {
        _id: String(row.id),
        name: row.name,
        code: row.code,
        status: legacyStatusToMern(row.status),
        accessToken: row.access_token || "",
        createdAt: row.created_at,
        updatedAt: row.created_at
      }
    : null;

class SupplierDoc {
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
    await db(T.suppliers)
      .where({ id: Number(this._id) })
      .update({
        name: this.name,
        code: this.code,
        status: mernStatusToLegacy(this.status),
        access_token: this.accessToken ?? ""
      });
    const fresh = await db(T.suppliers).where({ id: Number(this._id) }).first();
    Object.assign(this, fromRow(fresh));
  }
}

class SupQuery {
  constructor(filter = {}) {
    this.filter = { ...filter };
    this._sort = null;
    this._skip = 0;
    this._limit = null;
    this._lean = false;
  }

  select() {
    return this;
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
    const filt = { ...this.filter };
    if (typeof filt.status === "string") {
      filt.status = mernStatusToLegacy(filt.status);
    }
    let q = db(T.suppliers);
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
    if (this._lean) return rows.map((r) => fromRow(r));
    return rows.map((r) => new SupplierDoc(r));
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

export const Supplier = {
  find(filter = {}) {
    return new SupQuery(filter);
  },

  findById(id) {
    const o = { lean: false };
    return {
      select() {
        return this;
      },
      lean() {
        o.lean = true;
        return this;
      },
      then(onF, onR) {
        return this.exec().then(onF, onR);
      },
      async exec() {
        const db = getKnex();
        const row = await db(T.suppliers).where({ id: Number(id) }).first();
        if (!row) return null;
        if (o.lean) return fromRow(row);
        return new SupplierDoc(row);
      }
    };
  },

  findOne(filter) {
    const q = new SupQuery(filter);
    q._limit = 1;
    return {
      select() {
        return this;
      },
      then(onF, onR) {
        return q.exec().then((rows) => onF(rows[0] || null), onR);
      }
    };
  },

  async countDocuments(filter = {}) {
    const db = getKnex();
    const filt = { ...filter };
    if (typeof filt.status === "string") {
      filt.status = mernStatusToLegacy(filt.status);
    }
    let q = db(T.suppliers);
    applyMongoWhere(q, filt, COL);
    const [r] = await q.count("* as cnt");
    return Number(r?.cnt ?? 0);
  },

  async create(data) {
    const db = getKnex();
    const code = String(data.code).trim().toUpperCase();
    try {
      const ins = await db(T.suppliers).insert({
        name: data.name.trim(),
        code,
        status: mernStatusToLegacy(data.status || "active"),
        access_token: data.accessToken || ""
      });
      const newId = Array.isArray(ins) ? ins[0] : ins;
      const row = await db(T.suppliers).where({ id: newId }).first();
      return new SupplierDoc(row);
    } catch (err) {
      throw dupErr(err);
    }
  },

  async deleteOne(filter) {
    const db = getKnex();
    const filt = { ...filter };
    if (typeof filt.status === "string") {
      filt.status = mernStatusToLegacy(filt.status);
    }
    let q = db(T.suppliers);
    applyMongoWhere(q, filt, COL);
    const n = await q.delete();
    return { deletedCount: n };
  },

  /** Active supplier by legacy API `access_token` (plaintext). */
  async findByAccessToken(plaintext) {
    const t = String(plaintext ?? "").trim();
    if (!t) return null;
    const db = getKnex();
    const row = await db(T.suppliers).where({ access_token: t, status: 1 }).first();
    return row ? new SupplierDoc(row) : null;
  }
};
