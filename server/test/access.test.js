import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { loginLimiter } from "../src/middleware/rateLimits.js";
import {
  bookingInScope,
  pinProductToScope,
  productInScope,
  scopeBookingMatch,
  staffScope
} from "../src/utils/staffScope.js";

test("an admin with no operator or airport is unrestricted", () => {
  const scope = staffScope({ role: "admin", operatorId: "*", airport: "*" });
  assert.deepEqual(scope, { operatorId: null, airport: null, none: false });
  assert.deepEqual(scopeBookingMatch(scope), {});
});

test("operator, agent and driver logins without an operator or airport see nothing", () => {
  for (const role of ["operator", "agent", "driver"]) {
    const scope = staffScope({ role, operatorId: "*", airport: "" });
    assert.equal(scope.none, true, role);
    assert.deepEqual(scopeBookingMatch(scope), { _id: { $in: [] } });
    assert.equal(bookingInScope(scope, { operatorId: "1", airport: "LTN" }), false);
  }
});

test("a scoped login only reaches its own operator and airport", () => {
  const scope = staffScope({ role: "agent", operatorId: "4", airport: "ltn" });
  assert.deepEqual(scopeBookingMatch(scope), { operatorId: "4", airport: "LTN" });
  assert.equal(bookingInScope(scope, { operatorId: "4", airport: "LTN" }), true);
  assert.equal(bookingInScope(scope, { operatorId: "5", airport: "LTN" }), false);
  assert.equal(bookingInScope(scope, { operatorId: "4", airport: "STN" }), false);
  assert.equal(productInScope(scope, { operatorId: "4", airport: "LTN" }), true);
  assert.equal(productInScope(scope, { operatorId: "", airport: "LTN" }), false);
});

test("booking documents are matched on their legacyOperatorId", () => {
  const scope = staffScope({ role: "operator", operatorId: "1", airport: "*" });
  assert.equal(bookingInScope(scope, { legacyOperatorId: "1", airport: "LTN" }), true);
  assert.equal(bookingInScope(scope, { legacyOperatorId: "2", airport: "LTN" }), false);
  assert.equal(bookingInScope(scope, { legacyOperatorId: "", airport: "LTN" }), false);
});

test("an admin limited to an operator is limited too", () => {
  const scope = staffScope({ role: "admin", operatorId: "4", airport: "*" });
  assert.equal(bookingInScope(scope, { operatorId: "5", airport: "" }), false);
});

test("products a scoped user creates or edits stay in their scope", () => {
  const user = { role: "operator", operatorId: "4", airport: "*" };
  assert.equal(pinProductToScope(user, { operatorId: "9", name: "x" }).operatorId, "4");
  assert.equal(pinProductToScope(user, { name: "x" }).operatorId, "4");
  assert.throws(() => pinProductToScope({ role: "operator", operatorId: "*" }, {}), /Forbidden/);
});

test("sign-in is limited to 10 failed attempts per IP, and successes do not count", async () => {
  const app = express();
  app.post("/login/ok", loginLimiter, (_req, res) => res.status(200).end());
  app.post("/login/bad", loginLimiter, (_req, res) => res.status(401).end());
  app.use((err, _req, res, _next) => res.status(err.statusCode || 500).end());
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    for (let i = 0; i < 5; i++) {
      assert.equal((await fetch(`${base}/login/ok`, { method: "POST" })).status, 200);
    }
    for (let i = 0; i < 10; i++) {
      assert.equal((await fetch(`${base}/login/bad`, { method: "POST" })).status, 401);
    }
    assert.equal((await fetch(`${base}/login/bad`, { method: "POST" })).status, 429);
  } finally {
    server.close();
  }
});
