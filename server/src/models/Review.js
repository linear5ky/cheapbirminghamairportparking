import { getKnex } from "../db/knex.js";
import { applyMongoWhere } from "../db/mongoWhere.js";
import { T } from "../db/tables.js";
import { legacyReviewStatusToMern, mernReviewStatusToLegacy } from "../db/legacyMaps.js";

const COL = {
  reference: "reference",
  websiteCode: "website_code",
  rating: "rating",
  description: "description",
  status: "status"
};

const websiteCodeToDb = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const fromRow = (row) =>
  row
    ? {
        _id: String(row.id),
        reference: row.reference,
        websiteCode: String(row.website_code),
        booking: null,
        customerName: "",
        airport: "",
        rating: row.rating,
        description: row.description || "",
        status: legacyReviewStatusToMern(row.status),
        createdAt: row.created_at,
        updatedAt: row.created_at
      }
    : null;

class ReviewDoc {
  constructor(row) {
    Object.assign(this, fromRow(row));
  }

  async save() {
    const db = getKnex();
    await db(T.reviews)
      .where({ id: Number(this._id) })
      .update({
        website_code: websiteCodeToDb(this.websiteCode),
        rating: this.rating,
        description: this.description,
        status: mernReviewStatusToLegacy(this.status)
      });
    const fresh = await db(T.reviews).where({ id: Number(this._id) }).first();
    Object.assign(this, fromRow(fresh));
  }
}

class ReviewQuery {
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
    const filt = { ...this.filter };
    if (filt.websiteCode != null && filt.websiteCode !== "") {
      filt.websiteCode = websiteCodeToDb(filt.websiteCode);
    }
    // Status names map to the legacy numeric codes, including inside operators like { $ne: "deleted" }
    // (left as text, MySQL would compare "deleted" as 0, which is the pending code).
    if (typeof filt.status === "string") {
      filt.status = mernReviewStatusToLegacy(filt.status);
    } else if (filt.status && typeof filt.status === "object") {
      filt.status = Object.fromEntries(
        Object.entries(filt.status).map(([op, v]) => [
          op,
          Array.isArray(v) ? v.map((x) => mernReviewStatusToLegacy(String(x))) : mernReviewStatusToLegacy(String(v))
        ])
      );
    }
    let q = db(T.reviews);
    applyMongoWhere(q, filt, COL);
    if (this._sort) {
      for (const [k, dir] of Object.entries(this._sort)) {
        const col =
          COL[k] || k.replace(/([A-Z])/g, "_$1").toLowerCase().replace(/^_/, "");
        q = q.orderBy(col, dir === -1 || dir === "desc" ? "desc" : "asc");
      }
    }
    if (this._limit != null) q = q.limit(this._limit);
    const rows = await q;
    return rows.map((r) => new ReviewDoc(r));
  }
}

export const Review = {
  find(filter = {}) {
    return new ReviewQuery(filter);
  },

  findById(id) {
    return {
      then(onF, onR) {
        return (async () => {
          const db = getKnex();
          const row = await db(T.reviews).where({ id: Number(id) }).first();
          return row ? new ReviewDoc(row) : null;
        })().then(onF, onR);
      }
    };
  },

  findOneAndUpdate(filter, update, opts = {}) {
    return {
      then(onF, onR) {
        return (async () => {
          const db = getKnex();
          const ref = update.reference || filter.reference;
          let row = ref ? await db(T.reviews).where({ reference: ref }).first() : null;
          if (!row && opts.upsert && ref) {
            const ins = await db(T.reviews).insert({
              website_code: websiteCodeToDb(update.websiteCode),
              reference: ref,
              rating: update.rating ?? 5,
              description: update.description ?? "",
              status: mernReviewStatusToLegacy(update.status ?? "pending")
            });
            const newId = Array.isArray(ins) ? ins[0] : ins;
            row = await db(T.reviews).where({ id: newId }).first();
          } else if (row) {
            await db(T.reviews)
              .where({ id: row.id })
              .update({
                website_code:
                  update.websiteCode != null
                    ? websiteCodeToDb(update.websiteCode)
                    : row.website_code,
                rating: update.rating ?? row.rating,
                description: update.description ?? row.description,
                status:
                  update.status != null
                    ? mernReviewStatusToLegacy(update.status)
                    : row.status
              });
            row = await db(T.reviews).where({ id: row.id }).first();
          }
          if (!row) return null;
          return opts.new === false ? null : new ReviewDoc(row);
        })().then(onF, onR);
      }
    };
  }
};
