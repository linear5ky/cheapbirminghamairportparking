/**
 * Apply Mongo-style filter objects to a Knex query builder (subset used by this app).
 * @param {import("knex").Knex.QueryBuilder} qb
 * @param {Record<string, unknown>} filter
 * @param {Record<string, string>} colMap logical key -> SQL column
 */
export const applyMongoWhere = (qb, filter, colMap = {}) => {
  if (!filter || typeof filter !== "object") return;

  const col = (k) => {
    if (k === "_id") return colMap._id || "id";
    return colMap[k] || snakeCase(k);
  };

  for (const [key, rawVal] of Object.entries(filter)) {
    if (key === "$or") {
      const branches = Array.isArray(rawVal) ? rawVal : [];
      qb.andWhere(function orWrap() {
        for (const branch of branches) {
          this.orWhere(function branchWrap() {
            applyMongoWhere(this, branch, colMap);
          });
        }
      });
      continue;
    }

    if (key === "$and") {
      const branches = Array.isArray(rawVal) ? rawVal : [];
      for (const branch of branches) {
        applyMongoWhere(qb, branch, colMap);
      }
      continue;
    }

    const column = col(key);
    applyValueOnColumn(qb, column, rawVal);
  }
};

function snakeCase(str) {
  return String(str).replace(/([A-Z])/g, "_$1").replace(/^_/, "").toLowerCase();
}

/** MySQL identifier for raw SQL: `col` or `alias`.`col` (not `alias.col`). */
function sqlColumnRef(column) {
  const s = String(column).trim();
  if (!s.includes(".")) {
    return `\`${s.replace(/`/g, "``")}\``;
  }
  return s
    .split(".")
    .map((part) => `\`${part.replace(/`/g, "``")}\``)
    .join(".");
}

function applyValueOnColumn(qb, column, val) {
  if (val instanceof RegExp) {
    applyRegex(qb, column, val);
    return;
  }
  if (val && typeof val === "object" && !Array.isArray(val) && !(val instanceof Date)) {
    const ops = val;
    const opKeys = Object.keys(ops).filter((k) => k.startsWith("$"));
    if (opKeys.length) {
      if ("$exists" in ops) {
        if (ops.$exists) qb.whereNotNull(column);
        else qb.whereNull(column);
      }
      if ("$in" in ops) {
        if (!ops.$in.length) qb.whereRaw("1 = 0");
        else qb.whereIn(column, ops.$in);
      }
      if ("$nin" in ops) {
        const vals = ops.$nin;
        const hasNull = vals.some((v) => v === null);
        const rest = vals.filter((v) => v !== null);
        if (hasNull) qb.whereNotNull(column);
        if (rest.length) {
          if (hasNull) qb.whereNotIn(column, rest);
          else qb.whereNotIn(column, rest);
        }
      }
      if ("$ne" in ops) {
        if (ops.$ne === null) qb.whereNotNull(column);
        else qb.whereNot(column, ops.$ne);
      }
      if ("$gte" in ops) qb.andWhere(column, ">=", ops.$gte);
      if ("$lte" in ops) qb.andWhere(column, "<=", ops.$lte);
      if ("$gt" in ops) qb.andWhere(column, ">", ops.$gt);
      if ("$lt" in ops) qb.andWhere(column, "<", ops.$lt);
      return;
    }
  }
  if (val === null) {
    qb.whereNull(column);
    return;
  }
  qb.andWhere(column, val);
}

function applyRegex(qb, column, rx) {
  const inner = rx.source.replace(/^\^/, "").replace(/\$$/, "");
  const exact = rx.source.startsWith("^") && rx.source.endsWith("$") && !inner.includes("(");
  if (exact) {
    const lit = inner.replace(/\\\./g, ".");
    const ref = sqlColumnRef(column);
    if (rx.ignoreCase) qb.whereRaw(`LOWER(${ref}) = LOWER(?)`, [lit]);
    else qb.where(column, lit);
    return;
  }
  const like = `%${inner.replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;
  const ref = sqlColumnRef(column);
  if (rx.ignoreCase) qb.whereRaw(`LOWER(${ref}) LIKE LOWER(?)`, [like]);
  else qb.where(column, "like", like);
}
