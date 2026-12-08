import { test } from "node:test";
import assert from "node:assert/strict";
import { assertSecureConfig } from "../src/config/env.js";
import bookingRoutes from "../src/routes/bookingRoutes.js";
import { mapRowToApi, payloadToDb } from "../src/services/websiteService.js";
import { escapeHtml } from "../src/utils/escapeHtml.js";

test("server refuses a missing, short or placeholder JWT secret", () => {
  for (const jwtSecret of ["", "change-me", "short-secret", "replace-with-a-long-random-secret-value"]) {
    assert.throws(() => assertSecureConfig({ jwtSecret }), /JWT_SECRET/);
  }
});

test("server accepts a long random JWT secret", () => {
  assert.doesNotThrow(() => assertSecureConfig({ jwtSecret: "9f".repeat(48) }));
});

test("there is no unauthenticated booking create route", () => {
  const publicCreate = bookingRoutes.stack.some((layer) => layer.route?.path === "/" && layer.route.methods.post);
  assert.equal(publicCreate, false);
});

test("website API never returns the Stripe secret", () => {
  const api = mapRowToApi({ id: 1, secret_key: "sk_test_abc", publisher_key: "pk_test_abc" });
  assert.equal(api.secretKey, undefined);
  assert.equal(api.stripeSecretConfigured, true);
  assert.equal(mapRowToApi({ id: 2, secret_key: "" }).stripeSecretConfigured, false);
});

test("a blank Stripe secret on save keeps the saved one", () => {
  assert.equal("secret_key" in payloadToDb({ secretKey: "" }), false);
  assert.equal("secret_key" in payloadToDb({ secretKey: "   " }), false);
  assert.equal("secret_key" in payloadToDb({ secretKey: null }), false);
  assert.equal(payloadToDb({ secretKey: " sk_test_new " }).secret_key, "sk_test_new");
  assert.equal(payloadToDb({ clearSecretKey: true }).secret_key, "");
});

test("escapeHtml neutralises markup in customer input", () => {
  assert.equal(
    escapeHtml(`<a href="x">Bob's</a> & co`),
    "&lt;a href=&quot;x&quot;&gt;Bob&#39;s&lt;/a&gt; &amp; co"
  );
  assert.equal(escapeHtml(null), "");
});
