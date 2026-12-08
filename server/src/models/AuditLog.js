import { getKnex } from "../db/knex.js";
import { applyMongoWhere } from "../db/mongoWhere.js";
import { T } from "../db/tables.js";
import { roleSlugFromDescription } from "../db/legacyMaps.js";

const COL = {
  actor: "actor_id",
  action: "action",
  resource: "resource",
  resourceId: "resource_id"
};

const parseJson = (v) => {
  if (v == null) return {};
  if (typeof v === "object") return JSON.parse(JSON.stringify(v));
  try {
    return JSON.parse(v);
  } catch {
    return {};
  }
};

const userSubset = (row) =>
  row
    ? {
        _id: String(row.id),
        firstName: row.first_name,
        lastName: row.last_name,
        email: row.email,
        role: roleSlugFromDescription(row.role_description)
      }
    : null;

const embedActors = async (logs) => {
  const db = getKnex();
  const ids = [...new Set(logs.map((l) => l.actor).filter(Boolean).map(Number))];
  const rows = ids.length
    ? await db({ u: T.users })
        .leftJoin({ r: T.roles }, "u.role_id", "r.id")
        .whereIn("u.id", ids)
        .select("u.*", "r.description as role_description")
    : [];
  const map = Object.fromEntries(rows.map((r) => [r.id, userSubset(r)]));
  return logs.map((l) => ({
    ...l,
    actor: l.actor ? map[Number(l.actor)] || null : null
  }));
};

export const AuditLog = {
  async create(data) {
    const db = getKnex();
    const ins = await db(T.auditLogs).insert({
      actor_id: data.actor != null ? Number(data.actor) : null,
      action: data.action,
      resource: data.resource,
      resource_id: data.resourceId || "",
      metadata: JSON.stringify(data.metadata || {}),
      ip: data.ip || "",
      user_agent: data.userAgent || ""
    });
    const newId = Array.isArray(ins) ? ins[0] : ins;
    const row = await db(T.auditLogs).where({ id: newId }).first();
    return {
      _id: String(row.id),
      actor: row.actor_id,
      action: row.action,
      resource: row.resource,
      resourceId: row.resource_id,
      metadata: parseJson(row.metadata),
      ip: row.ip,
      userAgent: row.user_agent,
      createdAt: row.created_at
    };
  },

  find(filter = {}) {
    const q = { filter, _sort: null, _skip: 0, _limit: null, _populate: false };
    return {
      populate() {
        q._populate = true;
        return this;
      },
      sort(spec) {
        q._sort = spec;
        return this;
      },
      skip(n) {
        q._skip = n;
        return this;
      },
      limit(n) {
        q._limit = n;
        return this;
      },
      then(onF, onR) {
        return (async () => {
          const db = getKnex();
          let qb = db(T.auditLogs);
          applyMongoWhere(qb, q.filter, COL);
          if (q._sort) {
            for (const [k, dir] of Object.entries(q._sort)) {
              const col =
                COL[k] || k.replace(/([A-Z])/g, "_$1").toLowerCase().replace(/^_/, "");
              qb = qb.orderBy(col, dir === -1 || dir === "desc" ? "desc" : "asc");
            }
          }
          if (q._skip) qb = qb.offset(q._skip);
          if (q._limit != null) qb = qb.limit(q._limit);
          const rows = await qb;
          let list = rows.map((row) => ({
            _id: String(row.id),
            actor: row.actor_id != null ? String(row.actor_id) : null,
            action: row.action,
            resource: row.resource,
            resourceId: row.resource_id,
            metadata: parseJson(row.metadata),
            ip: row.ip,
            userAgent: row.user_agent,
            createdAt: row.created_at,
            updatedAt: row.updated_at
          }));
          if (q._populate) list = await embedActors(list);
          return list;
        })().then(onF, onR);
      }
    };
  },

  async countDocuments(filter = {}) {
    const db = getKnex();
    let qb = db(T.auditLogs);
    applyMongoWhere(qb, filter, COL);
    const [r] = await qb.count("* as cnt");
    return Number(r?.cnt ?? 0);
  }
};
