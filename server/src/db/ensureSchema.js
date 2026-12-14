import { T } from "./tables.js";

/**
 * Legacy DB already has tbl_* tables. We only ensure small MERN-only helpers
 * that do not exist in the PHP schema (refresh tokens, generated invoices).
 */
const auxStatements = [
  `CREATE TABLE IF NOT EXISTS ${T.auditLogs} (
    id INT NOT NULL AUTO_INCREMENT,
    actor_id INT NULL,
    action VARCHAR(128) NOT NULL,
    resource VARCHAR(128) NOT NULL,
    resource_id VARCHAR(128) NOT NULL DEFAULT '',
    metadata JSON NOT NULL,
    ip VARCHAR(64) NOT NULL DEFAULT '',
    user_agent VARCHAR(512) NOT NULL DEFAULT '',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_audit_actor (actor_id),
    KEY idx_audit_created (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS ${T.refreshTokens} (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    token_hash VARCHAR(128) NOT NULL,
    expires_at DATETIME(3) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_refresh_hash (token_hash),
    KEY idx_refresh_user (user_id),
    KEY idx_refresh_expires (expires_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS ${T.invoices} (
    id INT NOT NULL AUTO_INCREMENT,
    invoice_type ENUM('admin','operator') NOT NULL,
    airport VARCHAR(128) NOT NULL DEFAULT '',
    operator_name VARCHAR(512) NOT NULL DEFAULT '',
    from_date DATETIME(3) NOT NULL,
    to_date DATETIME(3) NOT NULL,
    generated_by_id INT NOT NULL,
    invoice_lines JSON NOT NULL,
    totals JSON NOT NULL,
    notes TEXT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (id),
    KEY idx_inv_type_dates (invoice_type, from_date, to_date)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
];

/**
 * @param {import("knex").Knex} db
 */
export const ensureSchema = async (db) => {
  for (const sql of auxStatements) {
    await db.raw(sql);
  }

  // Sender address is separate from smtpuser so Mailjet can authenticate with an API key
  // while From stays an address on the linked domain.
  if (await db.schema.hasTable(T.settings)) {
    const hasFrom = await db.schema.hasColumn(T.settings, "fromemail");
    if (!hasFrom) {
      await db.schema.alterTable(T.settings, (table) => {
        table.string("fromemail", 100).nullable();
      });
    }
  }

  if (await db.schema.hasTable(T.websiteConfigs)) {
    const hasMeta = await db.schema.hasColumn(T.websiteConfigs, "meta_description");
    if (!hasMeta) {
      await db.schema.alterTable(T.websiteConfigs, (table) => {
        table.string("meta_description", 320).nullable();
      });
    }

    // Fills the Birmingham site only while the brand typo or the SEO fields are still empty.
    // Later edits in Admin > Domains are left alone. Same rules as sql/patches/004-seo-meta-description.sql.
    const metaDescription =
      "Compare Birmingham Airport (BHX) park and ride and meet and greet parking. Live prices, secure booking, and UK customer support.";
    const introduction =
      "<p>We compare trusted car parks serving <strong>Birmingham Airport (BHX)</strong> so you can see live prices for your travel dates and book in minutes. Choose park and ride or meet and greet options from vetted, insured operators.</p>";
    await db.raw(
      `UPDATE \`${T.websiteConfigs}\` SET
        web_name = 'Cheap Birmingham Airport Parking',
        legal_name = REPLACE(legal_name, 'Aiport', 'Airport'),
        airport_name = COALESCE(NULLIF(TRIM(airport_name), ''), 'Birmingham Airport (BHX)'),
        title = COALESCE(NULLIF(TRIM(title), ''), 'Cheap Birmingham Airport Parking | BHX Park & Ride'),
        meta_description = COALESCE(NULLIF(TRIM(meta_description), ''), ?),
        introduction = COALESCE(NULLIF(TRIM(introduction), ''), ?)
      WHERE domain LIKE ?
        AND (
          web_name LIKE '%Aiport%'
          OR TRIM(COALESCE(title, '')) = ''
          OR TRIM(COALESCE(meta_description, '')) = ''
          OR TRIM(COALESCE(introduction, '')) = ''
        )`,
      [metaDescription, introduction, "%cheapbirminghamairportparking.co.uk%"]
    );
    await db.raw(
      `UPDATE \`${T.websiteConfigs}\` SET why_choose = ''
      WHERE domain LIKE ?
        AND why_choose IN (?, ?)`,
      [
        "%cheapbirminghamairportparking.co.uk%",
        "<ul><li>Live prices for your exact travel dates</li><li>Park and ride and meet and greet options</li><li>Secure checkout with Stripe</li><li>UK-based customer support</li></ul>",
        "<ul><li>Live prices for your exact travel dates</li><li>Park and ride and meet &amp; greet options</li><li>Secure checkout with Stripe</li><li>UK-based customer support</li></ul>"
      ]
    );
  }
};
