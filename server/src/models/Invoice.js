import { getKnex } from "../db/knex.js";
import { applyMongoWhere } from "../db/mongoWhere.js";
import { T } from "../db/tables.js";

const COL = {
  invoiceType: "invoice_type",
  airport: "airport",
  operatorName: "operator_name",
  fromDate: "from_date",
  toDate: "to_date",
  generatedBy: "generated_by_id",
  createdAt: "created_at"
};

const parseJson = (v, fb) => {
  if (v == null) return fb;
  if (typeof v === "object") return JSON.parse(JSON.stringify(v));
  if (typeof v === "string") {
    try {
      return JSON.parse(v);
    } catch {
      return fb;
    }
  }
  try {
    return JSON.parse(JSON.stringify(v));
  } catch {
    return fb;
  }
};

const userGenSubset = (row) =>
  row
    ? {
        _id: String(row.id),
        firstName: row.first_name,
        lastName: row.last_name,
        email: row.email
      }
    : null;

const fromRow = (row, embeddedUser = null) =>
  row
    ? {
        _id: String(row.id),
        invoiceType: row.invoice_type,
        airport: row.airport || "",
        operatorName: row.operator_name || "",
        fromDate: row.from_date,
        toDate: row.to_date,
        generatedBy: embeddedUser || String(row.generated_by_id),
        lines: parseJson(row.invoice_lines, []),
        totals: parseJson(row.totals, {}),
        notes: row.notes || "",
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }
    : null;

class InvoiceDoc {
  constructor(row, embeddedUser = null) {
    Object.assign(this, fromRow(row, embeddedUser));
  }
}

class InvoiceQuery {
  constructor(filter = {}) {
    this.filter = { ...filter };
    this._sort = null;
    this._limit = null;
    this._populate = null;
  }

  populate(path, fields) {
    if (path === "generatedBy") this._populate = fields || "firstName lastName email";
    return this;
  }

  sort(spec) {
    this._sort = spec;
    return this;
  }

  limit(n) {
    this._limit = n;
    return this;
  }

  then(onF, onR) {
    return this.exec().then(onF, onR);
  }

  async exec() {
    const db = getKnex();
    let q = db(T.invoices);
    applyMongoWhere(q, this.filter, COL);
    if (this._sort) {
      for (const [k, dir] of Object.entries(this._sort)) {
        const col =
          COL[k] || k.replace(/([A-Z])/g, "_$1").toLowerCase().replace(/^_/, "");
        q = q.orderBy(col, dir === -1 || dir === "desc" ? "desc" : "asc");
      }
    }
    if (this._limit != null) q = q.limit(this._limit);
    const rows = await q;
    let userMap = {};
    if (this._populate) {
      const uids = [...new Set(rows.map((r) => r.generated_by_id).filter(Boolean))];
      const urows = uids.length ? await db(T.users).whereIn("id", uids) : [];
      userMap = Object.fromEntries(urows.map((r) => [r.id, userGenSubset(r)]));
    }
    return rows.map((r) => new InvoiceDoc(r, userMap[r.generated_by_id] || null));
  }
}

export const Invoice = {
  find(filter = {}) {
    return new InvoiceQuery(filter);
  },

  findById(id) {
    const ctx = { populate: null };
    return {
      populate(path, fields) {
        if (path === "generatedBy") ctx.populate = fields || "firstName lastName email";
        return this;
      },
      then(onF, onR) {
        return (async () => {
          const db = getKnex();
          const row = await db(T.invoices).where({ id: Number(id) }).first();
          if (!row) return null;
          let u = null;
          if (ctx.populate) {
            const ur = await db(T.users).where({ id: row.generated_by_id }).first();
            u = userGenSubset(ur);
          }
          return new InvoiceDoc(row, u);
        })().then(onF, onR);
      }
    };
  },

  async create(data) {
    const db = getKnex();
    const lines = (data.lines || []).map((l) => ({
      ...l,
      booking: l.booking != null ? String(l.booking) : l.booking
    }));
    const ins = await db(T.invoices).insert({
      invoice_type: data.invoiceType,
      airport: data.airport ?? "",
      operator_name: data.operatorName ?? "",
      from_date: data.fromDate,
      to_date: data.toDate,
      generated_by_id: Number(data.generatedBy),
      invoice_lines: JSON.stringify(lines),
      totals: JSON.stringify(data.totals != null ? data.totals : {}),
      notes: data.notes ?? ""
    });
    const newId = Array.isArray(ins) ? ins[0] : ins;
    const row = await db(T.invoices).where({ id: newId }).first();
    return new InvoiceDoc(row);
  }
};
