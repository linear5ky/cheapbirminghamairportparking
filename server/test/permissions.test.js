import { test } from "node:test";
import assert from "node:assert/strict";
import {
  getEffectivePermissions,
  hasEveryPermission,
  ROLE_PERMISSIONS
} from "../src/config/permissions.js";

test("admin has audit:read", () => {
  const perms = getEffectivePermissions({ role: "admin", permissions: [] });
  assert.ok(perms.includes("audit:read"));
});

test("operator lacks audit:read by default", () => {
  const perms = getEffectivePermissions({ role: "operator", permissions: [] });
  assert.ok(!perms.includes("audit:read"));
});

test("operator can read operators but not change them", () => {
  const perms = getEffectivePermissions({ role: "operator", permissions: [] });
  assert.ok(perms.includes("operators:read"));
  assert.ok(!perms.includes("operators:write"));
});

test("operator cannot see or change supplier API tokens", () => {
  const perms = getEffectivePermissions({ role: "operator", permissions: [] });
  assert.ok(perms.includes("suppliers:read"));
  assert.ok(!perms.includes("suppliers:write"));
});

test("operator can read promotions but not create them", () => {
  const perms = getEffectivePermissions({ role: "operator", permissions: [] });
  assert.ok(perms.includes("promotions:read"));
  assert.ok(!perms.includes("promotions:write"));
});

test("operator can read websites but not change their settings or Stripe keys", () => {
  const perms = getEffectivePermissions({ role: "operator", permissions: [] });
  assert.ok(perms.includes("websites:read"));
  assert.ok(!perms.includes("websites:write"));
});

test("only admins have invoices", () => {
  for (const role of ["operator", "agent", "driver", "supplier"]) {
    const perms = getEffectivePermissions({ role, permissions: [] });
    assert.ok(!perms.some((p) => p.startsWith("invoices:")), role);
  }
});

test("agent has websites read only", () => {
  const perms = getEffectivePermissions({ role: "agent", permissions: [] });
  assert.ok(perms.includes("websites:read"));
  assert.ok(!perms.includes("websites:write"));
});

test("agent can read promotions but not create them", () => {
  const perms = getEffectivePermissions({ role: "agent", permissions: [] });
  assert.ok(perms.includes("promotions:read"));
  assert.ok(!perms.includes("promotions:write"));
});

test("agent has agents read for promotion dropdown", () => {
  const perms = getEffectivePermissions({ role: "agent", permissions: [] });
  assert.ok(perms.includes("agents:read"));
  assert.ok(!perms.includes("agents:write"));
});

test("operator has agents read/write", () => {
  const perms = getEffectivePermissions({ role: "operator", permissions: [] });
  assert.ok(perms.includes("agents:read"));
  assert.ok(perms.includes("agents:write"));
});

test("supplier role lacks promotions", () => {
  const perms = getEffectivePermissions({ role: "supplier", permissions: [] });
  assert.ok(!perms.includes("promotions:read"));
});

test("supplier role can read suppliers list only", () => {
  const perms = getEffectivePermissions({ role: "supplier", permissions: [] });
  assert.ok(perms.includes("suppliers:read"));
  assert.ok(!perms.includes("suppliers:write"));
});

test("extra user.permissions are additive", () => {
  const perms = getEffectivePermissions({
    role: "operator",
    permissions: ["audit:read"]
  });
  assert.ok(perms.includes("audit:read"));
  assert.ok(perms.includes("bookings:read"));
});

test("hasEveryPermission", () => {
  const user = { role: "admin", permissions: [] };
  assert.ok(hasEveryPermission(user, "settings:write", "audit:read"));
  assert.ok(!hasEveryPermission({ role: "driver", permissions: [] }, "audit:read"));
});

test("ROLE_PERMISSIONS has expected roles", () => {
  assert.ok(ROLE_PERMISSIONS.admin.length > 0);
  assert.ok(ROLE_PERMISSIONS.operator.length > 0);
});

test("agents and drivers cannot change bookings, so they get no Add booking screen", () => {
  for (const role of ["agent", "driver"]) {
    const perms = getEffectivePermissions({ role, permissions: [] });
    assert.ok(perms.includes("bookings:read"), role);
    assert.ok(!perms.includes("bookings:write"), role);
  }
});
