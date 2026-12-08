import { randomUUID } from "crypto";
import { parse } from "csv-parse/sync";
import { StatusCodes } from "http-status-codes";
import { AppError, clientMessage } from "../utils/AppError.js";
import { bookingService } from "./bookingService.js";

const MAX_ROWS = 500;
const MAX_BYTES = 2 * 1024 * 1024;

/** Normalize CSV header keys to lowercase trimmed. */
function normKey(k) {
  return String(k ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
}

function normRow(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    out[normKey(k)] = typeof v === "string" ? v.trim() : v;
  }
  return out;
}

function pick(r, ...names) {
  for (const n of names) {
    const k = normKey(n);
    if (r[k] !== undefined && r[k] !== null && String(r[k]).trim() !== "") return String(r[k]).trim();
  }
  return "";
}

function parseDateToIso(val, field) {
  const s = String(val ?? "").trim();
  if (!s) throw new AppError(`Missing date: ${field}`, StatusCodes.BAD_REQUEST);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) {
    throw new AppError(`Invalid date for ${field}: ${s}`, StatusCodes.BAD_REQUEST);
  }
  return d.toISOString();
}

function rowToPayload(r) {
  const first = pick(r, "firstname", "first_name");
  const last = pick(r, "surname", "last_name");
  const customerName = [first, last].filter(Boolean).join(" ").trim();
  if (customerName.length < 2) {
    throw new AppError("Row needs firstName and/or surname (min 2 chars total)", StatusCodes.BAD_REQUEST);
  }

  const productId = pick(r, "product_id", "productid");
  if (!productId) throw new AppError("Row missing product_id", StatusCodes.BAD_REQUEST);

  const vehicleReg = pick(r, "carreg", "car_reg", "vehiclereg", "vehicle_reg");
  if (!vehicleReg || vehicleReg.length < 2) throw new AppError("Row missing carReg", StatusCodes.BAD_REQUEST);

  const emailRaw = pick(r, "email");
  const email =
    emailRaw ||
    `import-${randomUUID()}@bookings.local`;

  const departureAt = parseDateToIso(pick(r, "depart_at", "departure", "departureat", "dropoff"), "depart_at");
  const returnAt = parseDateToIso(pick(r, "return_at", "return", "returnat", "pickup"), "return_at");

  const priceRaw = pick(r, "price", "order_price", "total");
  const supplierPriceOverride = priceRaw ? Number(priceRaw) : undefined;
  if (priceRaw && !Number.isFinite(supplierPriceOverride)) {
    throw new AppError(`Invalid price: ${priceRaw}`, StatusCodes.BAD_REQUEST);
  }

  const bookingRef = pick(r, "reference", "bookingref", "booking_ref") || undefined;

  const outTerminal = pick(r, "outterminal", "departure_terminal");
  const retTerminal = pick(r, "retterminal", "return_terminal");
  const outFlt = pick(r, "outfltno", "out_flt_no", "departure_flight");
  const inFlt = pick(r, "infltno", "in_flt_no", "return_flight");
  const carColour = pick(r, "carcolour", "car_colour", "colour", "carcolor");

  const passengersRaw = pick(r, "passenger", "passengers");
  const passengers = passengersRaw ? Math.min(12, Math.max(1, parseInt(passengersRaw, 10) || 1)) : 1;

  const notesParts = [];
  const agentId = pick(r, "agent_id", "agentid");
  const airport = pick(r, "airport");
  const bookedAt = pick(r, "booked_at", "bookedat");
  if (agentId) notesParts.push(`agent_id=${agentId}`);
  if (airport) notesParts.push(`airport=${airport}`);
  if (bookedAt) notesParts.push(`booked_at=${bookedAt}`);

  return {
    payload: {
      customerName,
      email,
      phone: pick(r, "contactnumber", "contact_number", "phone") || undefined,
      vehicleReg,
      vehicleMake: pick(r, "carmake", "car_make", "vehiclemake") || undefined,
      vehicleModel: pick(r, "carmodel", "car_model", "vehiclemodel") || undefined,
      vehicleColour: carColour || undefined,
      departureTerminal: outTerminal || undefined,
      returnTerminal: retTerminal || undefined,
      departureFlightNumber: outFlt || undefined,
      returnFlightNumber: inFlt || undefined,
      departureAt,
      returnAt,
      passengers,
      productId,
      source: "admin",
      notes: notesParts.length ? notesParts.join("; ") : undefined
    },
    options: {
      bookingRefOverride: bookingRef || undefined,
      supplierPriceOverride: supplierPriceOverride != null && Number.isFinite(supplierPriceOverride) ? supplierPriceOverride : undefined,
      paymentProvider: "none"
    }
  };
}

/**
 * Import bookings from a CSV buffer. Expects a header row (legacy-style or aliases).
 * @param {Buffer} buffer
 */
export async function importBookingsFromCsvBuffer(buffer) {
  if (!buffer || buffer.length === 0) {
    throw new AppError("Empty file", StatusCodes.BAD_REQUEST);
  }
  if (buffer.length > MAX_BYTES) {
    throw new AppError(`File too large (max ${MAX_BYTES / 1024 / 1024}MB)`, StatusCodes.BAD_REQUEST);
  }

  let records;
  try {
    records = parse(buffer.toString("utf8"), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true,
      bom: true
    });
  } catch (e) {
    throw new AppError(`Invalid CSV: ${e.message}`, StatusCodes.BAD_REQUEST);
  }

  if (!records.length) {
    throw new AppError("CSV has no data rows", StatusCodes.BAD_REQUEST);
  }
  if (records.length > MAX_ROWS) {
    throw new AppError(`Too many rows (max ${MAX_ROWS})`, StatusCodes.BAD_REQUEST);
  }

  const created = [];
  const errors = [];

  for (let i = 0; i < records.length; i++) {
    const rowNum = i + 2; // 1-based header + data
    const r = normRow(records[i]);
    try {
      const { payload, options } = rowToPayload(r);
      const booking = await bookingService.create(payload, options);
      created.push({ row: rowNum, bookingRef: booking.bookingRef, id: booking._id });
    } catch (err) {
      errors.push({
        row: rowNum,
        message: clientMessage(err, "This row could not be saved")
      });
    }
  }

  return {
    totalRows: records.length,
    createdCount: created.length,
    errorCount: errors.length,
    created,
    errors
  };
}
