import { StatusCodes } from "http-status-codes";
import { getKnex } from "../db/knex.js";
import { T } from "../db/tables.js";
import { AppError } from "../utils/AppError.js";
import { notifyWebsiteDomainsChangedForCors } from "./websiteCorsOrigins.js";

const table = T.websiteConfigs;

const fieldMap = {
  shortCode: "short_code",
  webName: "web_name",
  airportName: "airport_name",
  domain: "domain",
  legalName: "legal_name",
  email: "email",
  type: "type",
  code: "code",
  title: "title",
  metaDescription: "meta_description",
  logo: "logo",
  reviews: "reviews",
  introduction: "introduction",
  customerService: "customer_service",
  footer: "footer",
  termsConditions: "terms_conditions",
  privacyPolicy: "privacy_policy",
  contactUs: "contact_us",
  whyChoose: "why_choose",
  headerColor: "header_color",
  footerColor: "footer_color",
  googleAnalyticsId: "google_analytics_id",
  googleAdwordsId: "google_adwords_id",
  googleConversionEventId: "google_conversion_event_id",
  secretKey: "secret_key",
  publisherKey: "publisher_key",
  cur: "cur",
  paymentRedirection: "payment_redirection"
};

export const mapRowToApi = (row) => {
  if (!row) return null;
  const base = {
    id: row.id,
    shortCode: row.short_code,
    webName: row.web_name,
    airportName: row.airport_name,
    domain: row.domain,
    legalName: row.legal_name,
    email: row.email,
    createdAt: row.created_at,
    type: row.type,
    code: row.code,
    title: row.title,
    metaDescription: row.meta_description,
    logo: row.logo,
    reviews: row.reviews,
    introduction: row.introduction,
    customerService: row.customer_service,
    footer: row.footer,
    termsConditions: row.terms_conditions,
    privacyPolicy: row.privacy_policy,
    contactUs: row.contact_us,
    whyChoose: row.why_choose,
    headerColor: row.header_color,
    footerColor: row.footer_color,
    googleAnalyticsId: row.google_analytics_id,
    googleAdwordsId: row.google_adwords_id,
    googleConversionEventId: row.google_conversion_event_id,
    publisherKey: row.publisher_key,
    cur: row.cur,
    paymentRedirection: row.payment_redirection
  };
  // The Stripe secret is write-only: the API only says whether one is saved.
  base.stripeSecretConfigured = !!(row.secret_key && String(row.secret_key).length > 0);
  return base;
};

export function payloadToDb(payload) {
  const row = {};
  for (const [camel, dbCol] of Object.entries(fieldMap)) {
    if (payload[camel] !== undefined) row[dbCol] = payload[camel];
  }
  // A blank secret keeps the saved one (the form never receives it); removing it is explicit.
  const secret = typeof payload.secretKey === "string" ? payload.secretKey.trim() : "";
  if (secret) row.secret_key = secret;
  else delete row.secret_key;
  if (payload.clearSecretKey === true) row.secret_key = "";
  return row;
}

/** Short codes identify a website to promotions and staff scoping, so two sites cannot share one. */
async function assertShortCodeFree(db, shortCode, exceptId = null) {
  const code = String(shortCode || "").trim();
  if (!code) return;
  let q = db(table).whereRaw("UPPER(TRIM(short_code)) = ?", [code.toUpperCase()]);
  if (exceptId != null) q = q.whereNot("id", exceptId);
  if (await q.first()) {
    throw new AppError(`Short code ${code} is already used by another website`, StatusCodes.CONFLICT);
  }
}

export const websiteService = {
  async list({ page = 1, limit = 10, search = "" }) {
    const db = getKnex();
    const take = Math.min(Number(limit) || 10, 100);
    const p = Math.max(Number(page) || 1, 1);
    const offset = (p - 1) * take;

    let q = db(table);
    const term = String(search || "").trim();
    if (term) {
      const safe = term.replace(/[%_\\]/g, "");
      if (safe) {
        const pat = `%${safe}%`;
        q = q.where((b) => {
          b.where("web_name", "like", pat)
            .orWhere("domain", "like", pat)
            .orWhere("code", "like", pat)
            .orWhere("legal_name", "like", pat)
            .orWhere("short_code", "like", pat)
            .orWhere("type", "like", pat);
        });
      }
    }

    const countRows = await q.clone().clearOrder().count("* as c");
    const total = Number(countRows[0]?.c ?? 0);

    const rows = await q
      .clone()
      .select(
        "id",
        "short_code",
        "web_name",
        "airport_name",
        "domain",
        "legal_name",
        "email",
        "created_at",
        "type",
        "code",
        "title",
        "logo",
        "reviews",
        "header_color",
        "footer_color",
        "secret_key",
        "publisher_key",
        "cur",
        "payment_redirection"
      )
      .orderBy("web_name", "asc")
      .limit(take)
      .offset(offset);

    return {
      items: rows.map((r) => mapRowToApi(r)),
      total,
      page: p,
      limit: take
    };
  },

  async getById(id) {
    const db = getKnex();
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId < 1) {
      throw new AppError("Website not found", StatusCodes.NOT_FOUND);
    }
    const row = await db(table).where("id", numericId).first();
    if (!row) {
      throw new AppError("Website not found", StatusCodes.NOT_FOUND);
    }
    return mapRowToApi(row);
  },

  async create(payload) {
    const db = getKnex();
    const row = payloadToDb(payload);
    await assertShortCodeFree(db, row.short_code);
    if (!row.code && row.short_code) row.code = row.short_code;
    if (row.secret_key == null) row.secret_key = "";
    /** Legacy column; not exposed in admin API — keep empty for new rows (reference-app has no UI for it). */
    row.payment_method_redirection = "";
    const inserted = await db(table).insert(row);
    const insertId = Array.isArray(inserted) ? inserted[0] : inserted;
    const created = await this.getById(insertId);
    await notifyWebsiteDomainsChangedForCors().catch(() => {});
    return created;
  },

  async update(id, payload) {
    const db = getKnex();
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId < 1) {
      throw new AppError("Website not found", StatusCodes.NOT_FOUND);
    }
    const row = payloadToDb(payload);
    if (Object.keys(row).length === 0) {
      return this.getById(numericId);
    }
    if (row.short_code != null) await assertShortCodeFree(db, row.short_code, numericId);
    if (row.short_code != null && row.code === undefined) {
      row.code = row.short_code;
    }
    const n = await db(table).where("id", numericId).update(row);
    if (n === 0) {
      throw new AppError("Website not found", StatusCodes.NOT_FOUND);
    }
    const updated = await this.getById(numericId);
    await notifyWebsiteDomainsChangedForCors().catch(() => {});
    return updated;
  },

  async remove(id) {
    const db = getKnex();
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId < 1) {
      throw new AppError("Website not found", StatusCodes.NOT_FOUND);
    }
    const n = await db(table).where("id", numericId).delete();
    if (n === 0) {
      throw new AppError("Website not found", StatusCodes.NOT_FOUND);
    }
    await notifyWebsiteDomainsChangedForCors().catch(() => {});
  }
};
