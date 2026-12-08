import bcrypt from "bcryptjs";
import { getKnex } from "../db/knex.js";
import { applyMongoWhere } from "../db/mongoWhere.js";
import { T } from "../db/tables.js";
import {
  mernRoleToRoleId,
  parseRolePermissionsJson,
  roleSlugFromDescription
} from "../db/legacyMaps.js";

const USER_COL = {
  _id: "u.id",
  firstName: "u.first_name",
  lastName: "u.last_name",
  email: "u.email",
  phone: "u.phone",
  status: "u.status"
};

const USER_COL_PLAIN = {
  _id: "id",
  firstName: "first_name",
  lastName: "last_name",
  email: "email",
  phone: "phone",
  status: "status"
};

const normalizeLegacyOperatorId = (v) => {
  const s = String(v ?? "").trim();
  if (s === "" || s === "*") return "*";
  return s;
};

const baseFromRow = (row, { omitPassword } = {}) => {
  if (!row) return null;
  const permissions = parseRolePermissionsJson(row.role_permissions);
  const op = row.operator_id;
  const operatorId =
    op === null || op === undefined || String(op).trim() === "" ? "*" : String(op).trim();
  const o = {
    _id: String(row.id),
    firstName: row.first_name || "",
    lastName: row.last_name || "",
    email: row.email,
    phone: row.phone || "",
    role: roleSlugFromDescription(row.role_description),
    status: row.status,
    accountType: row.type === "Client" ? "Client" : "Staff",
    airport: row.airport != null && String(row.airport).trim() !== "" ? String(row.airport).trim() : "*",
    operatorId,
    permissions,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
  if (!omitPassword) o._passwordHash = row.password;
  return o;
};

const hashPassword = async (plain) => bcrypt.hash(plain, 10);

async function resolveRoleIdForSlug(db, slug) {
  const want = String(slug || "agent").toLowerCase();
  const rows = await db(T.roles).select("id", "description");
  for (const r of rows) {
    if (roleSlugFromDescription(r.description) === want) return r.id;
  }
  return mernRoleToRoleId(want);
}

class UserDoc {
  constructor(row, { omitPassword } = {}) {
    Object.assign(this, baseFromRow(row, { omitPassword }));
    this._passwordDirty = false;
    this._pendingPassword = null;
  }

  comparePassword(candidate) {
    if (!this._passwordHash) return Promise.resolve(false);
    return bcrypt.compare(candidate, this._passwordHash);
  }

  toObject() {
    const o = { ...this };
    delete o._passwordHash;
    delete o._passwordDirty;
    delete o._pendingPassword;
    return o;
  }

  toJSON() {
    return this.toObject();
  }

  set password(plain) {
    this._passwordDirty = true;
    this._pendingPassword = plain;
  }

  async save() {
    const db = getKnex();
    const roleId = await resolveRoleIdForSlug(db, this.role);
    const patch = {
      first_name: this.firstName,
      last_name: this.lastName,
      email: this.email,
      phone: this.phone,
      status: this.status,
      role_id: roleId,
      type: this.accountType === "Client" ? "Client" : "Staff",
      airport: this.airport != null && String(this.airport).trim() !== "" ? String(this.airport).trim() : "*",
      operator_id: normalizeLegacyOperatorId(this.operatorId)
    };
    if (this._passwordDirty && this._pendingPassword) {
      patch.password = await hashPassword(this._pendingPassword);
      this._passwordHash = patch.password;
      this._passwordDirty = false;
      this._pendingPassword = null;
    }
    await db(T.users).where({ id: Number(this._id) }).update(patch);
    const fresh = await db({ u: T.users })
      .leftJoin({ r: T.roles }, "u.role_id", "r.id")
      .where("u.id", Number(this._id))
      .select("u.*", "r.description as role_description", "r.permissions as role_permissions")
      .first();
    Object.assign(this, baseFromRow(fresh, { omitPassword: false }));
  }
}

class UserQuery {
  constructor(initial = {}) {
    this.filter = { ...initial };
    this._sort = null;
    this._skip = 0;
    this._limit = null;
    this._omitPassword = false;
  }

  select(sel) {
    if (sel === "-password") this._omitPassword = true;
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

  then(onF, onR) {
    return this.exec().then(onF, onR);
  }

  catch(onR) {
    return this.exec().catch(onR);
  }

  async exec() {
    const db = getKnex();
    const filt = { ...this.filter };
    const roleSlug = typeof filt.role === "string" ? filt.role : null;
    if (roleSlug) delete filt.role;

    let q = db({ u: T.users }).leftJoin({ r: T.roles }, "u.role_id", "r.id");
    if (roleSlug) {
      const roleId = await resolveRoleIdForSlug(db, roleSlug);
      q = q.where("u.role_id", roleId);
    }
    applyMongoWhere(q, filt, USER_COL);
    if (this._sort) {
      for (const [k, dir] of Object.entries(this._sort)) {
        const col = USER_COL[k] || `u.${k.replace(/([A-Z])/g, "_$1").toLowerCase().replace(/^_/, "")}`;
        q = q.orderBy(col, dir === -1 || dir === "desc" ? "desc" : "asc");
      }
    }
    if (this._skip) q = q.offset(this._skip);
    if (this._limit != null) q = q.limit(this._limit);
    const rows = await q.select("u.*", "r.description as role_description", "r.permissions as role_permissions");
    return rows.map((r) => new UserDoc(r, { omitPassword: this._omitPassword }));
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

export const User = {
  find(filter = {}) {
    return new UserQuery(filter);
  },

  findById(id) {
    const q = new UserQuery({});
    q.filter = { _id: id };
    return {
      select(sel) {
        if (sel === "-password") q._omitPassword = true;
        return this;
      },
      then(onF, onR) {
        return this.exec().then(onF, onR);
      },
      async exec() {
        const db = getKnex();
        const row = await db({ u: T.users })
          .leftJoin({ r: T.roles }, "u.role_id", "r.id")
          .where("u.id", Number(id))
          .select("u.*", "r.description as role_description", "r.permissions as role_permissions")
          .first();
        if (!row) return null;
        return new UserDoc(row, { omitPassword: q._omitPassword });
      }
    };
  },

  findOne(filter) {
    const q = new UserQuery(filter);
    q._limit = 1;
    return {
      select(sel) {
        if (sel === "-password") q._omitPassword = true;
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
    const roleSlug = typeof filt.role === "string" ? filt.role : null;
    if (roleSlug) delete filt.role;
    let q = db(T.users);
    if (roleSlug) {
      const roleId = await resolveRoleIdForSlug(db, roleSlug);
      q = q.where("role_id", roleId);
    }
    applyMongoWhere(q, filt, USER_COL_PLAIN);
    const [r] = await q.count("* as cnt");
    return Number(r?.cnt ?? 0);
  },

  async create(data) {
    const db = getKnex();
    const roleId = await resolveRoleIdForSlug(db, data.role || "agent");
    const row = {
      first_name: data.firstName,
      last_name: data.lastName ?? "",
      email: data.email.toLowerCase().trim(),
      phone: data.phone ?? "",
      password: await hashPassword(data.password),
      role_id: roleId,
      status: data.status || "active",
      operator_id: normalizeLegacyOperatorId(data.operatorId),
      type: data.accountType === "Client" ? "Client" : "Staff",
      airport:
        data.airport != null && String(data.airport).trim() !== ""
          ? String(data.airport).trim()
          : "*"
    };
    try {
      await db(T.users).insert(row);
    } catch (err) {
      throw dupErr(err);
    }
    const created = await db({ u: T.users })
      .leftJoin({ r: T.roles }, "u.role_id", "r.id")
      .where("u.email", row.email)
      .select("u.*", "r.description as role_description", "r.permissions as role_permissions")
      .orderBy("u.id", "desc")
      .first();
    return new UserDoc(created, { omitPassword: false });
  },

  async deleteOne(filter) {
    const db = getKnex();
    const filt = { ...filter };
    const roleSlug = typeof filt.role === "string" ? filt.role : null;
    if (roleSlug) delete filt.role;
    let q = db(T.users);
    if (roleSlug) {
      const roleId = await resolveRoleIdForSlug(db, roleSlug);
      q = q.where("role_id", roleId);
    }
    applyMongoWhere(q, filt, USER_COL_PLAIN);
    const n = await q.delete();
    return { deletedCount: n };
  }
};
