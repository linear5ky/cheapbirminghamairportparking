import knexFactory from "knex";
import { env } from "../config/env.js";

let knex = null;

export const getKnex = () => {
  if (!knex) {
    knex = knexFactory({
      client: "mysql2",
      connection: {
        host: env.mysql.host,
        port: env.mysql.port,
        user: env.mysql.user,
        password: env.mysql.password,
        database: env.mysql.database,
        dateStrings: false,
        timezone: "Z",
        /**
         * Force utf8mb4 on the wire so smart quotes / typographic chars / emojis
         * round-trip into legacy `tbl_*` columns once they're converted to utf8mb4
         * (see `sql/patches/001-upgrade-legacy-database.sql`). Without this, a server
         * `my.cnf` with `character-set-client-handshake=FALSE` can downgrade us to
         * latin1 and trigger ER_TRUNCATED_WRONG_VALUE_FOR_FIELD on save.
         */
        charset: "utf8mb4"
      },
      pool: {
        min: 0,
        max: 10,
        /**
         * The tbl_* schema comes from a PHP app that ran on non-strict MariaDB, where text longer than
         * a (often short) legacy column is cut to fit and GROUP BY is lenient. MySQL 8 and MariaDB
         * 10.2+ default to strict mode, which turns those writes into errors, so the API sets the
         * mode the schema was built for on its own connections. The server's global setting is
         * left alone.
         */
        afterCreate: (conn, done) => {
          conn.query("SET SESSION sql_mode = 'NO_ENGINE_SUBSTITUTION'", (err) => done(err, conn));
        }
      }
    });
  }
  return knex;
};
