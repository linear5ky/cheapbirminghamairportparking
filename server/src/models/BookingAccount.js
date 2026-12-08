import { getKnex } from "../db/knex.js";
import { applyMongoWhere } from "../db/mongoWhere.js";
import { T } from "../db/tables.js";

const COL = {
  airport: "airport",
  fromDate: "date_from",
  toDate: "date_to"
};

const fromRow = (row) =>
  row
    ? {
        _id: String(row.id),
        airport: row.airport,
        fromDate: row.date_from,
        toDate: row.date_to,
        googleCost: Number(row.google_cost) || 0,
        googleCostRefund: 0,
        disputeAmount: 0,
        officeCost: Number(row.amount) || 0,
        customAdjustments: [],
        screenshotUrl:
          row.gcost_image && String(row.gcost_image).startsWith("http")
            ? row.gcost_image
            : "",
        createdAt: row.created_at,
        updatedAt: row.created_at
      }
    : null;

class BookingAccountDoc {
  constructor(row) {
    Object.assign(this, fromRow(row));
  }
}

class BaQuery {
  constructor(filter = {}) {
    this.filter = { ...filter };
    this._sort = null;
    this._limit = null;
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
    let q = db(T.bookingAccounts);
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
    return rows.map((r) => new BookingAccountDoc(r));
  }
}

export const BookingAccount = {
  find(filter = {}) {
    return new BaQuery(filter);
  },

  findOneAndUpdate(match, payload, opts = {}) {
    return {
      then(onF, onR) {
        return (async () => {
          const db = getKnex();
          let row = await db(T.bookingAccounts)
            .where({
              airport: match.airport,
              date_from: match.fromDate,
              date_to: match.toDate
            })
            .first();
          const patch = {
            google_cost: payload.googleCost,
            amount: payload.officeCost,
            qty: payload.qty ?? 1,
            gcost_image: payload.screenshotUrl ?? ""
          };
          const clean = {};
          for (const [k, v] of Object.entries(patch)) {
            if (v !== undefined) clean[k] = v;
          }
          if (!row && opts.upsert) {
            const ins = await db(T.bookingAccounts).insert({
              airport: payload.airport ?? match.airport,
              date_from: payload.fromDate ?? match.fromDate,
              date_to: payload.toDate ?? match.toDate,
              qty: payload.qty ?? 1,
              amount: payload.officeCost ?? 0,
              google_cost: payload.googleCost ?? 0,
              gcost_image: payload.screenshotUrl ?? ""
            });
            const newId = Array.isArray(ins) ? ins[0] : ins;
            row = await db(T.bookingAccounts).where({ id: newId }).first();
          } else if (row && Object.keys(clean).length) {
            await db(T.bookingAccounts).where({ id: row.id }).update(clean);
            row = await db(T.bookingAccounts).where({ id: row.id }).first();
          }
          return row && opts.new !== false ? new BookingAccountDoc(row) : null;
        })().then(onF, onR);
      }
    };
  }
};
