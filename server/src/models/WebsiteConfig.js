import { getKnex } from "../db/knex.js";
import { T } from "../db/tables.js";
import { normalizePublicHost } from "../utils/publicHost.js";

/** Trim DB text; empty → null so JSON stays clean for optional public tag IDs. */
const trimPublicTagId = (v) => {
  if (v == null) return null;
  const t = String(v).trim();
  return t || null;
};

const fromRow = (row) =>
  row
    ? {
        _id: String(row.id),
        id: row.id,
        domain: row.domain,
        siteName: row.web_name,
        shortCode: row.short_code || "",
        pageTitle: row.title || "",
        metaDescription: row.meta_description || "",
        introduction: row.introduction || "",
        whyChoose: row.why_choose || "",
        logo: row.logo || "",
        reviewsBanner: row.reviews || "",
        footerSnippet: row.footer || "",
        /** Rich HTML from admin Websites form — public booking page legal / contact modals. */
        termsConditions: row.terms_conditions || "",
        privacyPolicy: row.privacy_policy || "",
        contactUs: row.contact_us || "",
        supportEmail: row.email,
        supportPhone: row.customer_service || "",
        currency: row.cur || "GBP",
        theme: {
          primaryColor: row.header_color || "#0F172A",
          accentColor: row.footer_color || "#06B6D4",
          surfaceColor: "#F8FAFC"
        },
        paymentProvider: row.secret_key && String(row.secret_key).length > 0 ? "stripe" : "none",
        /** Legacy `tbl_websites.payment_redirection`: `self` or sibling domain for `payments.php` card host. */
        paymentRedirection: String(row.payment_redirection || "self").trim() || "self",
        /** GA4 / legacy UA measurement id — public (same as legacy `footer.php` gtag `id`). */
        googleAnalyticsId: trimPublicTagId(row.google_analytics_id),
        /** Google Ads / AW container id for `gtag('config', …)`. */
        googleAdwordsId: trimPublicTagId(row.google_adwords_id),
        /** Ads conversion `send_to` value (e.g. `AW-xxx/yyy`). */
        googleConversionEventId: trimPublicTagId(row.google_conversion_event_id),
        active: true,
        createdAt: row.created_at,
        updatedAt: row.created_at
      }
    : null;

export const WebsiteConfig = {
  async findById(rawId) {
    const n = Number(rawId);
    if (!Number.isInteger(n) || n < 1) return null;
    const db = getKnex();
    const row = await db(T.websiteConfigs).where("id", n).first();
    return row ? fromRow(row) : null;
  },

  /**
   * Match `tbl_websites.domain` to the browser host. Supports comma / semicolon / pipe–separated
   * hosts in one row, optional `http(s)://`, and leading `www.` on either side.
   */
  async findByDomain(domain) {
    const hostNorm = normalizePublicHost(domain);
    if (!hostNorm) return null;
    const db = getKnex();
    const raw = String(domain || "").trim();

    const rowExact = await db(T.websiteConfigs).whereRaw("LOWER(TRIM(domain)) = LOWER(?)", [raw]).first();
    if (rowExact) return fromRow(rowExact);

    const rows = await db(T.websiteConfigs).select("*").whereNotNull("domain").where("domain", "!=", "");
    for (const r of rows) {
      const segments = String(r.domain || "")
        .split(/[,;|]+/)
        .map((p) => normalizePublicHost(p))
        .filter(Boolean);
      if (segments.includes(hostNorm)) return fromRow(r);
    }
    return null;
  }
};
