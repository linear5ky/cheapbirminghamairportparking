/**
 * Fine-grained permissions merged with role defaults.
 * Users may have additional entries in `user.permissions` (additive).
 */
export const ALL_PERMISSIONS = [
  "audit:read",
  "settings:read",
  "settings:write",
  "bookings:read",
  "bookings:write",
  "products:read",
  "products:write",
  "reports:read",
  "invoices:read",
  "invoices:write",
  "reviews:read",
  "reviews:write",
  "reviews:moderate",
  "users:manage",
  "operators:read",
  "operators:write",
  "suppliers:read",
  "suppliers:write",
  "promotions:read",
  "promotions:write",
  "websites:read",
  "websites:write",
  "agents:read",
  "agents:write"
];

export const ROLE_PERMISSIONS = {
  admin: [...ALL_PERMISSIONS],
  // Operators work inside their own operator/airport (utils/staffScope.js). Anything that reaches
  // across operators stays with admins: operator records, website settings and Stripe keys,
  // supplier API tokens, promotions (a code can discount any product) and invoices.
  operator: [
    "bookings:read",
    "bookings:write",
    "products:read",
    "products:write",
    "reports:read",
    "reviews:read",
    "reviews:write",
    "reviews:moderate",
    "settings:read",
    "operators:read",
    "suppliers:read",
    "promotions:read",
    "websites:read",
    "agents:read",
    "agents:write"
  ],
  // Changing bookings is for admins and operators (bookingService assertStaffCanWriteBooking).
  driver: ["bookings:read"],
  supplier: ["products:read", "bookings:read", "suppliers:read"],
  agent: [
    "bookings:read",
    "reports:read",
    "operators:read",
    "promotions:read",
    "websites:read",
    "agents:read"
  ]
};

export const getEffectivePermissions = (user) => {
  if (!user) return [];
  const base = ROLE_PERMISSIONS[user.role] || [];
  const extra = Array.isArray(user.permissions) ? user.permissions : [];
  return [...new Set([...base, ...extra])];
};

export const hasEveryPermission = (user, ...required) => {
  const effective = new Set(getEffectivePermissions(user));
  return required.every((p) => effective.has(p));
};
