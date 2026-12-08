import Stripe from "stripe";
import { randomUUID } from "crypto";
import { env } from "../config/env.js";
import { getKnex } from "../db/knex.js";
import { T } from "../db/tables.js";
import { mernBookingStatusToLegacy } from "../db/legacyMaps.js";
import { Booking } from "../models/Booking.js";
import { Product } from "../models/Product.js";
import { bookingService } from "./bookingService.js";
import { emailService } from "./emailService.js";
import { AppError } from "../utils/AppError.js";
import { StatusCodes } from "http-status-codes";
import {
  buildLegacyPaymentsPhpUrl,
  isLegacyExternalPaymentHost,
  legacyPaymentsHost
} from "../utils/legacyPaymentRedirect.js";

let stripeSingleton = null;

export const getStripe = () => {
  if (!env.stripeSecretKey) return null;
  if (!stripeSingleton) {
    stripeSingleton = new Stripe(env.stripeSecretKey);
  }
  return stripeSingleton;
};

/** One Stripe SDK instance per distinct secret key (multi-tenant `tbl_websites.secret_key`). */
const stripeBySecretKey = new Map();

function getStripeForSecretKey(secretKey) {
  const sk = String(secretKey || "").trim();
  if (!sk) return null;
  if (!stripeBySecretKey.has(sk)) {
    stripeBySecretKey.set(sk, new Stripe(sk));
  }
  return stripeBySecretKey.get(sk);
}

/** Legacy `public/south/var.php`: `secret_key` may be `sk_…,VendorName` — only the first segment is the Stripe secret. */
function normalizeWebsiteStripeSecret(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  return s.split(",")[0].trim() || "";
}

/** @param {unknown} websiteId `tbl_websites.id` */
async function loadWebsitePaymentRow(websiteId) {
  const n = Number(websiteId);
  if (!Number.isInteger(n) || n < 1) return null;
  const db = getKnex();
  return db(T.websiteConfigs)
    .select(
      "publisher_key",
      "secret_key",
      "payment_redirection",
      "domain",
      "short_code",
      "web_name"
    )
    .where("id", n)
    .first();
}

function stripeKeysFromWebsiteRow(row) {
  if (!row) return null;
  const secretKey = normalizeWebsiteStripeSecret(row.secret_key);
  const publishableKey = String(row.publisher_key || "").trim();
  if (!secretKey || !publishableKey) return null;
  return { secretKey, publishableKey };
}

async function listWebsiteStripeClients() {
  const db = getKnex();
  const rows = await db(T.websiteConfigs).select("secret_key", "publisher_key");
  const clients = [];
  const seen = new Set();
  for (const row of rows) {
    const keys = stripeKeysFromWebsiteRow(row);
    if (!keys) continue;
    if (seen.has(keys.secretKey)) continue;
    seen.add(keys.secretKey);
    const stripe = getStripeForSecretKey(keys.secretKey);
    if (stripe) clients.push(stripe);
  }
  return clients;
}

async function retrieveStripePaymentIntent(paymentIntentId, websiteIdHint) {
  const clients = [];
  const global = getStripe();
  if (global) clients.push(global);

  if (websiteIdHint != null) {
    const row = await loadWebsitePaymentRow(websiteIdHint);
    const keys = stripeKeysFromWebsiteRow(row);
    if (keys) {
      const stripe = getStripeForSecretKey(keys.secretKey);
      if (stripe && !clients.includes(stripe)) clients.push(stripe);
    }
  }

  for (const stripe of await listWebsiteStripeClients()) {
    if (!clients.includes(stripe)) clients.push(stripe);
  }

  let lastError;
  for (const stripe of clients) {
    try {
      return await stripe.paymentIntents.retrieve(paymentIntentId);
    } catch (err) {
      lastError = err;
      const missing =
        err?.code === "resource_missing" || err?.statusCode === 404 || err?.raw?.code === "resource_missing";
      if (!missing) throw err;
    }
  }

  throw new AppError(
    lastError?.message || "Payment not found. Check that Stripe keys match the account used for checkout.",
    StatusCodes.NOT_FOUND
  );
}

const minAmountUnits = (currency) => {
  const c = currency.toLowerCase();
  if (c === "jpy" || c === "krw") return 1;
  return 30;
};

export const paymentService = {
  /**
   * Public payment UI config. Per-site Stripe when `tbl_websites` has both keys; otherwise server `STRIPE_*`.
   * @param {{ websiteId?: number }} [opts]
   */
  async getPublicConfig(opts = {}) {
    const { websiteId } = opts;
    const base = {
      squareEnabled: Boolean(env.squareAccessToken && env.squareLocationId),
      defaultCurrency: env.defaultCurrency
    };

    if (websiteId != null) {
      const row = await loadWebsitePaymentRow(websiteId);
      const siteKeys = stripeKeysFromWebsiteRow(row);
      const legacyExternal =
        row && isLegacyExternalPaymentHost(row.payment_redirection, row.domain);

      if (legacyExternal) {
        return {
          ...base,
          stripeEnabled: true,
          legacyExternalPayment: true,
          stripePublishableKey: null
        };
      }
      if (siteKeys) {
        return {
          ...base,
          stripeEnabled: true,
          legacyExternalPayment: false,
          stripePublishableKey: siteKeys.publishableKey
        };
      }
    }

    return {
      ...base,
      stripeEnabled: Boolean(env.stripeSecretKey && env.stripePublishableKey),
      legacyExternalPayment: false,
      stripePublishableKey: env.stripePublishableKey || null
    };
  },

  async createStripePaymentIntent(bookingPayload) {
    const { websiteId, ...bookingBody } = bookingPayload;
    const paymentRow = websiteId != null ? await loadWebsitePaymentRow(websiteId) : null;
    const siteKeys = stripeKeysFromWebsiteRow(paymentRow);
    const useLegacyExternal =
      paymentRow && isLegacyExternalPaymentHost(paymentRow.payment_redirection, paymentRow.domain);

    let stripe;
    let publishableKeyOut;
    if (siteKeys) {
      stripe = getStripeForSecretKey(siteKeys.secretKey);
      publishableKeyOut = siteKeys.publishableKey;
    } else if (!useLegacyExternal) {
      stripe = getStripe();
      publishableKeyOut = env.stripePublishableKey || null;
    }

    if (!useLegacyExternal && (!stripe || !publishableKeyOut)) {
      throw new AppError(
        "Stripe is not configured for this website. Add publishable and secret keys on the domain, set STRIPE_PUBLISHABLE_KEY / STRIPE_SECRET_KEY on the server, or use Payment redirection to a legacy payments host.",
        StatusCodes.SERVICE_UNAVAILABLE
      );
    }

    // The browser must not choose the source: anything but "website" waives the booking fee.
    const booking = await bookingService.create(
      { ...bookingBody, source: "website" },
      { paymentProvider: "stripe", websiteShortCode: paymentRow?.short_code, websiteId: websiteId ?? null }
    );

    if (useLegacyExternal) {
      const host = legacyPaymentsHost(paymentRow.payment_redirection, paymentRow.domain);
      if (!host) {
        await Booking.findByIdAndDelete(booking._id);
        throw new AppError("Invalid payment redirection host for this website.", StatusCodes.BAD_REQUEST);
      }
      const product = await Product.findById(bookingBody.productId);
      const productName = product?.name || paymentRow.web_name || "Parking";
      const externalRedirectUrl = buildLegacyPaymentsPhpUrl(host, booking, {
        productName,
        websiteCode: paymentRow.short_code || "",
        websiteId: Number(websiteId)
      });
      return {
        booking,
        externalRedirectUrl,
        clientSecret: null,
        publishableKey: null
      };
    }

    const currency = booking.currency || env.defaultCurrency;
    const amount = Math.round(booking.totalPrice * 100);
    const minUnits = minAmountUnits(currency);
    if (amount < minUnits) {
      await Booking.findByIdAndDelete(booking._id);
      throw new AppError(
        `Amount too small for ${currency.toUpperCase()} (minimum ${minUnits / 100} major units)`,
        StatusCodes.BAD_REQUEST
      );
    }

    let paymentIntent;
    try {
      paymentIntent = await stripe.paymentIntents.create(
        {
          amount,
          currency,
          payment_method_types: ["card"],
          metadata: {
            bookingId: booking._id.toString(),
            bookingRef: booking.bookingRef,
            ...(websiteId != null ? { websiteId: String(websiteId) } : {})
          },
          receipt_email: booking.email
        },
        { idempotencyKey: `pi_booking_${booking._id}` }
      );
    } catch (err) {
      // Do not leave an unpaid booking behind when Stripe refuses to start the payment.
      await Booking.findByIdAndDelete(booking._id).catch(() => {});
      // eslint-disable-next-line no-console
      console.error("Stripe PaymentIntent creation failed:", err);
      throw new AppError("Card payment could not be started. Please try again.", StatusCodes.BAD_GATEWAY);
    }

    booking.stripePaymentIntentId = paymentIntent.id;
    await booking.save();

    return {
      booking,
      clientSecret: paymentIntent.client_secret,
      publishableKey: publishableKeyOut,
      externalRedirectUrl: null
    };
  },

  /**
   * Card checkouts the customer never finished stay as unpaid "new" bookings, which hold capacity and
   * would get reminder emails. Cancel them an hour after checkout started. A payment that still
   * succeeds later is restored by the webhook (reconcileStripePaymentIntentSucceeded). Only the last
   * two days are looked at, so older imported bookings are never touched.
   */
  async expireAbandonedCheckouts() {
    const db = getKnex();
    return db(T.bookings)
      .where("status", mernBookingStatusToLegacy("new"))
      .whereNot("is_paid", 1)
      .whereRaw("payment_id LIKE 'pi\\_%'")
      .whereRaw("created_at <= NOW() - INTERVAL 60 MINUTE")
      .whereRaw("created_at >= NOW() - INTERVAL 2 DAY")
      .update({ status: mernBookingStatusToLegacy("cancelled"), reason: "Card payment not completed" });
  },

  async reconcileStripePaymentIntentSucceeded(paymentIntent) {
    const bookingId = paymentIntent.metadata?.bookingId;
    if (!bookingId) return null;
    // The webhook and the payment return page both report the same payment: confirm it once.
    const existing = await Booking.findById(bookingId);
    if (!existing) return null;
    if (existing.paymentStatus === "paid") return bookingId;

    const chargeId =
      typeof paymentIntent.latest_charge === "string"
        ? paymentIntent.latest_charge
        : paymentIntent.latest_charge?.id || "";

    await Booking.findByIdAndUpdate(bookingId, {
      paymentStatus: "paid",
      status: "confirmed",
      stripePaymentIntentId: paymentIntent.id
    });

    if (chargeId) {
      try {
        await Booking.findByIdAndUpdate(bookingId, { transactionId: chargeId });
      } catch {
        // Legacy tbl_booking.transaction_id may be too short for Stripe ch_ IDs; booking is still paid.
      }
    }
    emailService.sendBookingConfirmation(bookingId).catch(() => {});
    return bookingId;
  },

  async reconcileStripePaymentIntentFailed(paymentIntent) {
    const bookingId = paymentIntent.metadata?.bookingId;
    if (!bookingId) return;
    await Booking.findByIdAndUpdate(bookingId, { paymentStatus: "failed" });
  },

  async reconcileStripeChargeRefunded(charge) {
    const piId = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
    if (!piId) return;
    const booking = await Booking.findOne({ stripePaymentIntentId: piId });
    if (!booking) return;
    booking.paymentStatus = "refunded";
    booking.status = "refunded";
    await booking.save();
  },

  /**
   * After Stripe redirects back to the site, confirm the PaymentIntent and mark the booking paid.
   * Webhooks remain the primary path in production; this covers local dev and missed webhook delivery.
   */
  async confirmStripePaymentReturn({ paymentIntentId, websiteId }) {
    const paymentIntent = await retrieveStripePaymentIntent(paymentIntentId, websiteId);
    const status = paymentIntent.status;
    let reconciled = false;

    if (status === "succeeded") {
      await this.reconcileStripePaymentIntentSucceeded(paymentIntent);
      reconciled = true;
    } else if (status === "canceled" || status === "requires_payment_method") {
      await this.reconcileStripePaymentIntentFailed(paymentIntent);
      reconciled = true;
    }

    const redirectStatus =
      status === "succeeded" ? "succeeded" : status === "processing" ? "processing" : "failed";

    return {
      status,
      redirectStatus,
      bookingRef: paymentIntent.metadata?.bookingRef || null,
      bookingId: paymentIntent.metadata?.bookingId || null,
      reconciled
    };
  },

  squareApiBase() {
    return env.squareEnvironment === "production"
      ? "https://connect.squareup.com"
      : "https://connect.squareupsandbox.com";
  },

  async createSquarePayment(bookingPayload, sourceId) {
    if (!env.squareAccessToken || !env.squareLocationId) {
      throw new AppError("Square is not configured", StatusCodes.SERVICE_UNAVAILABLE);
    }

    const booking = await bookingService.create(
      { ...bookingPayload, source: "website" },
      { paymentProvider: "square" }
    );
    const currency = (booking.currency || env.defaultCurrency).toUpperCase();
    const amountMinor = Math.round(booking.totalPrice * 100);

    const idempotencyKey = randomUUID();
    const url = `${this.squareApiBase()}/v2/payments`;

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.squareAccessToken}`,
        "Content-Type": "application/json",
        "Square-Version": "2024-10-17"
      },
      body: JSON.stringify({
        idempotency_key: idempotencyKey,
        location_id: env.squareLocationId,
        source_id: sourceId,
        amount_money: {
          amount: amountMinor,
          currency
        },
        reference_id: booking.bookingRef,
        note: `Booking ${booking.bookingRef}`
      })
    });

    const json = await res.json();
    if (!res.ok || json.errors?.length) {
      await Booking.findByIdAndDelete(booking._id);
      const msg = json.errors?.map((e) => e.detail).join("; ") || "Square payment failed";
      throw new AppError(msg, StatusCodes.BAD_REQUEST);
    }

    const payment = json.payment;
    booking.squarePaymentId = payment.id;
    booking.paymentStatus = payment.status === "COMPLETED" ? "paid" : "pending";
    booking.status = payment.status === "COMPLETED" ? "confirmed" : "new";
    await booking.save();

    if (booking.paymentStatus === "paid") {
      emailService.sendBookingConfirmation(booking._id).catch(() => {});
    }

    return { booking, squarePayment: payment };
  }
};
