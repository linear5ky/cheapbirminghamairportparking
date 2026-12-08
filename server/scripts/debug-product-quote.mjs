/**
 * Diagnose why a product quote returns "No parking price…".
 *
 * From `server/`:
 *   node scripts/debug-product-quote.mjs LHR-DUCK-dmo92hns9e3t
 *   node scripts/debug-product-quote.mjs LHR-DUCK-dmo92hns9e3t 2026-04-22T10:00:00.000Z 2026-04-29T10:00:00.000Z
 */
import "../src/config/env.js";
import { Product } from "../src/models/Product.js";
import { computeParkingSubtotal, quoteProductStay } from "../src/services/productPricingQuoteService.js";

const code = process.argv[2];
if (!code) {
  console.error("Usage: node scripts/debug-product-quote.mjs <product_code> [departureIso] [returnIso]");
  process.exit(1);
}

const depArg = process.argv[3];
const retArg = process.argv[4];

async function main() {
  const doc = await Product.findOne({ code: code.trim() }).lean();
  if (!doc) {
    console.error(`No active product with code=${JSON.stringify(code)}`);
    process.exit(2);
  }
  const p = doc;
  console.log("Product:", p.code, p.name, "id=", p._id);
  console.log("dailyRate (list/score_price):", p.dailyRate);
  console.log("linkedProductCode:", p.linkedProductCode || "(none)");
  console.log("rateBands:", (p.rateBands || []).length, "dateRanges:", (p.dateRanges || []).length);
  for (const r of p.dateRanges || []) {
    const bits = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map(
      (k) => `${k}=${r[k] != null && r[k] !== "" ? r[k] : "—"}`
    );
    console.log("  range", r.dateFrom, "→", r.dateTo, bits.join(" "));
  }

  const retDefault = new Date(Date.now() + 9 * 86400000).toISOString();
  const depDefault = new Date(Date.now() + 8 * 86400000).toISOString();
  const departureAt = depArg || depDefault;
  const returnAt = retArg || retDefault;

  const sub = computeParkingSubtotal(p, departureAt, returnAt);
  console.log("\ncomputeParkingSubtotal(", departureAt, ",", returnAt, ")");
  console.log(sub);

  const q = await quoteProductStay(p, { departureAt, returnAt, addonIds: [] });
  console.log("\nquoteProductStay blocked=", q.blocked);
  console.log(q.reason || "(ok)");
  if (!q.blocked) console.log("days", q.days, "parkingSubtotal", q.parkingSubtotal);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
