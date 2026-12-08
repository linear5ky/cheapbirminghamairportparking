/**
 * Fix `tbl_ranges` weekday columns that reference non-existent `tbl_product_band_master.id`
 * for this product (common after band rows were re-inserted without remapping range ids).
 *
 * Usage (from server/):
 *   node scripts/repair-orphan-range-band-ids.mjs LHR-DUCK-dmo92hns9e3t
 *   node scripts/repair-orphan-range-band-ids.mjs 56
 *
 * Each orphan weekday value is set to the **lowest** band master id for the product (first band).
 * Re-open pricing in admin and re-assign weekdays if you use multiple bands.
 */
import "../src/config/env.js";
import { getKnex } from "../src/db/knex.js";
import { T } from "../src/db/tables.js";

const arg = process.argv[2];
if (!arg) {
  console.error("Usage: node scripts/repair-orphan-range-band-ids.mjs <product_code|numeric_id>");
  process.exit(1);
}

const WEEK_DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

async function main() {
  const db = getKnex();
  const sid = /^\d+$/.test(String(arg).trim()) ? Number(arg) : null;
  const row = sid
    ? await db(T.products).where({ id: sid }).whereNull("deleted_at").first()
    : await db(T.products).where({ product_code: String(arg).trim() }).whereNull("deleted_at").first();
  if (!row) {
    console.error("Product not found.");
    process.exit(2);
  }
  const pid = row.id;
  const masters = await db(T.productBandMaster).where({ product_id: pid }).orderBy("id", "asc").pluck("id");
  if (!masters.length) {
    console.error("No band masters for this product; add bands in admin first.");
    process.exit(3);
  }
  const valid = new Set(masters.map(Number));
  const fallback = masters[0];
  const ranges = await db(T.ranges).where({ product_id: pid });
  let updates = 0;
  for (const r of ranges) {
    const patch = {};
    for (const d of WEEK_DAYS) {
      const v = r[d];
      if (v == null || v === "") continue;
      const n = Number(v);
      if (!Number.isFinite(n) || n <= 0) continue;
      if (!valid.has(n)) {
        patch[d] = fallback;
        updates += 1;
      }
    }
    if (Object.keys(patch).length) {
      await db(T.ranges).where({ id: r.id }).update(patch);
      console.log("Updated range id=", r.id, "dfrom=", r.dfrom, "dto=", r.dto, patch);
    }
  }
  console.log("Done. Orphan weekday cells fixed:", updates, "product_id=", pid, "fallback_master_id=", fallback);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
