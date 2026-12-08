import { getKnex } from "../db/knex.js";
import { ensureSchema } from "../db/ensureSchema.js";
import { env } from "./env.js";

export const connectDatabase = async () => {
  const db = getKnex();
  try {
    await db.raw("SELECT 1");
  } catch (err) {
    if (err && err.code === "ER_ACCESS_DENIED_ERROR") {
      // eslint-disable-next-line no-console
      console.error(
        [
          "MySQL login failed (wrong user/password or host).",
          `Trying: user=${env.mysql.user} host=${env.mysql.host} port=${env.mysql.port} database=${env.mysql.database}`,
          "Fix: set MYSQL_USER, MYSQL_PASSWORD, MYSQL_HOST, MYSQL_DATABASE in server/.env to match THIS machine's MySQL (local XAMPP/WAMP/Docker/MySQL Installer — not necessarily the same as production).",
          "Test: mysql -h HOST -u USER -p DATABASE"
        ].join("\n")
      );
    }
    throw err;
  }
  await ensureSchema(db);
  // eslint-disable-next-line no-console
  console.log("MySQL connected");
};
