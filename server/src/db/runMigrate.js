import { connectDatabase } from "../config/database.js";

(async () => {
  await connectDatabase();
  // eslint-disable-next-line no-console
  console.log(
    "Auxiliary tables ensured (tbl_audit_logs, tbl_api_refresh_tokens, tbl_invoices). Legacy tbl_* must already exist."
  );
  process.exit(0);
})().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});
