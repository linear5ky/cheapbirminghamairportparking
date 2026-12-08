import { StatusCodes } from "http-status-codes";
import { AppError } from "./AppError.js";

const unrestricted = (v) => {
  const s = String(v ?? "").trim();
  return s === "" || s === "*" || s === "0";
};

/**
 * Which bookings and products a staff login may see and change, from the operator and airport set
 * on the user ("*" means any). Admins are unrestricted unless one is set. Operator, agent and driver
 * logins with neither set get nothing rather than everything, so an account has to be tied to an
 * operator or airport before it can see customer data. Suppliers keep their own third-party scope
 * (bookingController `applySupplierScope`).
 */
export function staffScope(user) {
  const operatorId = unrestricted(user?.operatorId) ? null : String(user.operatorId).trim();
  const airport = unrestricted(user?.airport) ? null : String(user.airport).trim().toUpperCase();
  const isAdmin = String(user?.role || "").toLowerCase() === "admin";
  return { operatorId, airport, none: !isAdmin && !operatorId && !airport };
}

export const isUnrestricted = (scope) => !scope.none && !scope.operatorId && !scope.airport;

/** The scope as a booking filter in the models' query syntax. */
export function scopeBookingMatch(scope) {
  if (!scope) return {};
  if (scope.none) return { _id: { $in: [] } };
  return {
    ...(scope.operatorId ? { operatorId: scope.operatorId } : {}),
    ...(scope.airport ? { airport: scope.airport } : {})
  };
}

export function bookingInScope(scope, booking) {
  if (scope.none) return false;
  // Booking documents carry the operator as `legacyOperatorId` (models/Booking.js).
  const bookingOperator = String(booking?.legacyOperatorId || booking?.operatorId || "");
  if (scope.operatorId && bookingOperator !== scope.operatorId) return false;
  if (scope.airport && String(booking?.airport || "").trim().toUpperCase() !== scope.airport) return false;
  return true;
}

export function productInScope(scope, product) {
  if (scope.none) return false;
  if (scope.operatorId && String(product?.operatorId || "") !== scope.operatorId) return false;
  if (scope.airport && String(product?.airport || "").trim().toUpperCase() !== scope.airport) return false;
  return true;
}

export function assertBookingInScope(user, booking) {
  if (!bookingInScope(staffScope(user), booking)) {
    throw new AppError("Forbidden", StatusCodes.FORBIDDEN);
  }
}

export function assertProductInScope(user, product) {
  if (!product || !productInScope(staffScope(user), product)) {
    throw new AppError("Forbidden", StatusCodes.FORBIDDEN);
  }
}

/**
 * Keep a product a scoped user creates or edits inside their scope: its operator and airport are
 * set to theirs. Product updates replace the whole record (omitted fields fall back to defaults),
 * so this applies to updates as well as creates.
 */
export function pinProductToScope(user, body) {
  const scope = staffScope(user);
  if (scope.none) {
    throw new AppError("Forbidden", StatusCodes.FORBIDDEN);
  }
  if (scope.operatorId) body.operatorId = scope.operatorId;
  if (scope.airport) body.airport = scope.airport;
  return body;
}
