import { getKnex } from "../db/knex.js";
import { T } from "../db/tables.js";

const fromRow = (row) =>
  row
    ? {
        _id: String(row.id),
        key: "global",
        smtpHost: row.smtphost || "",
        smtpUser: row.smtpuser || "",
        smtpPass: row.smtppass || "",
        smtpPort: row.smtpport ?? 587,
        bccEmail: row.bccemail || "",
        fromEmail: row.fromemail || "",
        capacityLimit: row.capacity_limit ?? 0,
        createdAt: null,
        updatedAt: null
      }
    : null;

const buildPatch = (payload) => {
  const patch = {};
  if (payload.smtpHost !== undefined) patch.smtphost = payload.smtpHost;
  if (payload.smtpUser !== undefined) patch.smtpuser = payload.smtpUser;
  if (payload.smtpPass !== undefined) patch.smtppass = payload.smtpPass;
  if (payload.smtpPort !== undefined) patch.smtpport = payload.smtpPort;
  if (payload.bccEmail !== undefined) patch.bccemail = payload.bccEmail;
  if (payload.fromEmail !== undefined) patch.fromemail = payload.fromEmail;
  if (payload.capacityLimit !== undefined) patch.capacity_limit = payload.capacityLimit;
  return patch;
};

export const Setting = {
  findOne(_filter) {
    return {
      then(onF, onR) {
        return (async () => {
          const db = getKnex();
          const row = await db(T.settings).orderBy("id", "asc").first();
          return row ? fromRow(row) : null;
        })().then(onF, onR);
      }
    };
  },

  async create(data) {
    const db = getKnex();
    const ins = await db(T.settings).insert({
      smtphost: data.smtpHost ?? "",
      smtpuser: data.smtpUser ?? "",
      smtppass: data.smtpPass ?? "",
      smtpport: data.smtpPort ?? 587,
      bccemail: data.bccEmail ?? "",
      fromemail: data.fromEmail ?? "",
      capacity_limit: data.capacityLimit ?? 0
    });
    const newId = Array.isArray(ins) ? ins[0] : ins;
    const row = await db(T.settings).where({ id: newId }).first();
    return fromRow(row);
  },

  findOneAndUpdate(_filter, payload, opts = {}) {
    return {
      then(onF, onR) {
        return (async () => {
          const db = getKnex();
          let row = await db(T.settings).orderBy("id", "asc").first();
          const clean = buildPatch(payload);
          if (!row && opts.upsert) {
            const ins = await db(T.settings).insert({
              smtphost: payload.smtpHost ?? "",
              smtpuser: payload.smtpUser ?? "",
              smtppass: payload.smtpPass ?? "",
              smtpport: payload.smtpPort ?? 587,
              bccemail: payload.bccEmail ?? "",
              fromemail: payload.fromEmail ?? "",
              capacity_limit: payload.capacityLimit ?? 0
            });
            const newId = Array.isArray(ins) ? ins[0] : ins;
            row = await db(T.settings).where({ id: newId }).first();
          }
          if (row && Object.keys(clean).length) {
            await db(T.settings).where({ id: row.id }).update(clean);
            row = await db(T.settings).where({ id: row.id }).first();
          }
          return row && opts.new !== false ? fromRow(row) : null;
        })().then(onF, onR);
      }
    };
  }
};
