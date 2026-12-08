import { getKnex } from "../db/knex.js";
import { applyMongoWhere } from "../db/mongoWhere.js";
import { T } from "../db/tables.js";
import {
  legacyBookingStatusToMern,
  legacyIsPaidToPaymentStatus,
  mernBookingStatusToLegacy,
  mernPaymentToIsPaid
} from "../db/legacyMaps.js";

/** Populated product subset for joins (avoids circular import with Product.js). */
const productSubsetFromRow = (row, fieldSpec) => {
  if (!row) return null;
  const keys = (fieldSpec || "name").split(/\s+/).filter(Boolean);
  const full = {
    _id: String(row.id),
    code: (row.product_code || "").trim(),
    name: row.name,
    airport: row.airport,
    supplierCode: (row.parent || "").trim().toUpperCase(),
    operatorId:
      row.operator_id != null && Number(row.operator_id) > 0 ? String(row.operator_id) : "",
    telephone: String(row.telephone || "").trim(),
    usefulInformation: String(row.useful_information || "").trim(),
    arrivalProcedures: String(row.arrival_procedures || "").trim(),
    departureProcedures: String(row.departure_procedures || "").trim(),
    securityMeasures: String(row.security_measures || "").trim()
  };
  const o = { _id: full._id };
  for (const k of keys) {
    if (k in full) o[k] = full[k];
  }
  return o;
};

export const BOOKING_FILTER_COL = {
  _id: "id",
  bookingRef: "reference",
  firstName: "firstName",
  surname: "surname",
  email: "email",
  phone: "contactNumber",
  vehicleReg: "carReg",
  vehicleMake: "carMake",
  vehicleModel: "carModel",
  flightDeparture: "OutFltNo",
  flightReturn: "InFltNo",
  departureAt: "depart_at",
  returnAt: "return_at",
  passengers: "passenger",
  product: "product_id",
  airport: "airport",
  operatorId: "operator_id",
  googleCost: "google_cost",
  status: "status",
  paymentStatus: "is_paid",
  stripePaymentIntentId: "payment_id",
  stripeChargeId: "receipt_number",
  squarePaymentId: "payment_id",
  totalPrice: "price",
  promoCode: "promocode",
  source: "source",
  thirdPartyRec: "third_party_rec",
  notes: "note_desc",
  bookedAt: "booked_at",
  createdAt: "created_at",
  updatedAt: "created_at"
};

function splitCustomerName(full) {
  const s = String(full || "").trim();
  if (!s) return { firstName: "", surname: "" };
  const i = s.indexOf(" ");
  if (i === -1) return { firstName: s, surname: "" };
  return { firstName: s.slice(0, i), surname: s.slice(i + 1).trim() };
}

function joinCustomerName(firstName, surname) {
  return [firstName, surname].filter(Boolean).join(" ").trim();
}

function stayDays(depart, ret) {
  if (!depart || !ret) return 1;
  const s = new Date(depart);
  s.setHours(0, 0, 0, 0);
  const e = new Date(ret);
  e.setHours(0, 0, 0, 0);
  return Math.max(1, Math.ceil((e - s) / (1000 * 60 * 60 * 24)));
}

/**
 * mysql2 must receive Date (or a driver-safe value), not ISO strings like `2026-04-08T19:00:00.000Z`,
 * or MySQL rejects them for DATETIME columns.
 */
function toMysqlDateTime(value) {
  if (value == null || value === "") {
    return new Date();
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? new Date() : value;
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

/** Typical `tbl_booking` VARCHAR lengths (reference UI used maxlength 10 for flight numbers). */
const BOOKING_STRING_MAX = {
  reference: 64,
  firstName: 100,
  surname: 100,
  email: 120,
  contactNumber: 40,
  carReg: 24,
  carMake: 80,
  carModel: 80,
  carColour: 50,
  OutTerminal: 120,
  RetTerminal: 120,
  OutFltNo: 10,
  InFltNo: 10,
  promocode: 48,
  promo_price: 32,
  source: 200,
  note_desc: 16000,
  transaction_id: 128,
  payment_id: 128,
  receipt_number: 128,
  airport: 64,
  reason: 2000,
  cancellation_fee: 64,
  booking_type: 32
};

function clipBookingStr(column, value) {
  if (value == null) return "";
  const s = String(value);
  const max = BOOKING_STRING_MAX[column];
  if (!max || s.length <= max) return s;
  return s.slice(0, max);
}

function pickOutFltNo(data) {
  const n = data.departureFlightNumber;
  if (n != null && String(n).trim() !== "") return String(n).trim();
  return String(data.flightDeparture ?? "").trim();
}

function pickInFltNo(data) {
  const n = data.returnFlightNumber;
  if (n != null && String(n).trim() !== "") return String(n).trim();
  return String(data.flightReturn ?? "").trim();
}

function inferPaymentProvider(row) {
  const pid = row.payment_id || "";
  if (String(pid).startsWith("pi_")) return "stripe";
  if (String(pid).length > 10) return "stripe";
  return "none";
}

export function normalizeLegacyBookingFilter(filter) {
  if (!filter || typeof filter !== "object") return filter;
  const out = { ...filter };
  if (typeof out.status === "string") {
    out.status = mernBookingStatusToLegacy(out.status);
  } else if (out.status && typeof out.status === "object" && Array.isArray(out.status.$in)) {
    out.status = { $in: out.status.$in.map((s) => mernBookingStatusToLegacy(String(s))) };
  } else if (out.status && typeof out.status === "object" && Array.isArray(out.status.$nin)) {
    out.status = { $nin: out.status.$nin.map((s) => mernBookingStatusToLegacy(String(s))) };
  }
  if (out.paymentStatus === "paid") {
    out.is_paid = 1;
    delete out.paymentStatus;
  } else if ("paymentStatus" in out) {
    delete out.paymentStatus;
  }
  return out;
}

async function loadAddonsByBookingIds(bookingIds) {
  const map = new Map();
  if (!bookingIds.length) return map;
  const db = getKnex();
  const links = await db(T.bookingAddons).whereIn("booking_id", bookingIds);
  if (!links.length) return map;
  const addonIds = [...new Set(links.map((l) => l.addon_id))];
  const defs = await db(T.productAddons).whereIn("id", addonIds);
  const defMap = Object.fromEntries(defs.map((d) => [d.id, d]));
  for (const l of links) {
    const d = defMap[l.addon_id];
    const arr = map.get(l.booking_id) || [];
    arr.push({
      addonId: String(l.addon_id),
      name: d?.addon_name || "",
      price: Number(d?.addon_price) || 0
    });
    map.set(l.booking_id, arr);
  }
  return map;
}

export const shapeBookingFromRow = (row, addonMap) => {
  if (!row) return null;
  const selectedAddons = addonMap?.get(row.id) || [];
  const addonsTotal = Number(
    selectedAddons.reduce((s, a) => s + (Number(a.price) || 0), 0).toFixed(2)
  );
  const totalPrice = Number(row.price) || 0;
  const parkingSubtotal = Math.max(0, Number((totalPrice - addonsTotal).toFixed(2)));
  const { firstName, surname } = row;
  return {
    _id: String(row.id),
    bookingRef: row.reference,
    customerName: joinCustomerName(firstName, surname),
    email: row.email,
    phone: row.contactNumber || "",
    vehicleReg: row.carReg,
    vehicleMake: row.carMake || "",
    vehicleModel: row.carModel || "",
    vehicleColour: row.carColour || "",
    departureTerminal: row.OutTerminal || "",
    returnTerminal: row.RetTerminal || "",
    flightDeparture: row.OutFltNo || "",
    flightReturn: row.InFltNo || "",
    departureAt: row.depart_at,
    returnAt: row.return_at,
    days: stayDays(row.depart_at, row.return_at),
    passengers: row.passenger,
    product: row.product_id != null ? String(row.product_id) : null,
    airport: row.airport || "",
    googleCost: row.google_cost ?? 0,
    status: legacyBookingStatusToMern(row.status),
    paymentStatus: legacyIsPaidToPaymentStatus(row.is_paid),
    paymentProvider: inferPaymentProvider(row),
    currency: "gbp",
    stripePaymentIntentId: String(row.payment_id || "").startsWith("pi_") ? row.payment_id : "",
    stripeChargeId: (() => {
      const receipt = String(row.receipt_number || "").trim();
      const txn = String(row.transaction_id || "").trim();
      if (receipt.startsWith("ch_")) return receipt;
      if (txn.startsWith("ch_")) return txn;
      return receipt;
    })(),
    squarePaymentId: "",
    totalPrice,
    parkingSubtotal,
    addonsTotal,
    selectedAddons,
    promoCode: row.promocode || "",
    source: row.source,
    thirdPartyRec: Number(row.third_party_rec) === 1,
    notes: row.note_desc || "",
    returnReminderSentAt: null,
    bookedAt: row.booked_at || row.created_at,
    bookingType: String(row.booking_type || "Online").trim() || "Online",
    transactionId: String(row.transaction_id || "").trim(),
    cancellationReason: row.reason != null ? String(row.reason) : "",
    cancellationFee: row.cancellation_fee != null && row.cancellation_fee !== "" ? String(row.cancellation_fee) : "",
    showCheckIn: Number(row.show_status) === 1,
    legacyOperatorId:
      row.operator_id != null && Number(row.operator_id) > 0 ? String(row.operator_id) : "",
    firstName: String(row.firstName ?? row.first_name ?? row.firstname ?? "").trim(),
    surname: String(row.surname ?? "").trim(),
    createdAt: row.created_at,
    updatedAt: row.created_at
  };
};

export const fromBookingRow = (row, addonMap) => shapeBookingFromRow(row, addonMap);

const embedProducts = async (bookings, fieldSpec) => {
  if (!bookings.length) return bookings;
  const db = getKnex();
  const ids = [...new Set(bookings.map((b) => b.product).filter(Boolean).map(Number))];
  const rows = ids.length ? await db(T.products).whereIn("id", ids) : [];
  const fullMap = Object.fromEntries(rows.map((r) => [String(r.id), productSubsetFromRow(r, fieldSpec)]));
  return bookings.map((b) => ({
    ...b,
    product: fullMap[String(b.product)] || null
  }));
};

const toInsertRow = (data) => {
  const split = splitCustomerName(data.customerName);
  const pay = mernPaymentToIsPaid(data.paymentStatus ?? "pending");
  return {
    reference: clipBookingStr("reference", data.bookingRef),
    firstName: clipBookingStr("firstName", split.firstName),
    surname: clipBookingStr("surname", split.surname),
    email: clipBookingStr("email", String(data.email).toLowerCase()),
    contactNumber: clipBookingStr("contactNumber", data.phone ?? ""),
    carReg: clipBookingStr("carReg", data.vehicleReg),
    carMake: clipBookingStr("carMake", data.vehicleMake ?? ""),
    carModel: clipBookingStr("carModel", data.vehicleModel ?? ""),
    carColour: clipBookingStr("carColour", data.vehicleColour ?? ""),
    OutTerminal: clipBookingStr("OutTerminal", data.departureTerminal ?? ""),
    RetTerminal: clipBookingStr("RetTerminal", data.returnTerminal ?? ""),
    OutFltNo: clipBookingStr("OutFltNo", pickOutFltNo(data)),
    InFltNo: clipBookingStr("InFltNo", pickInFltNo(data)),
    depart_at: toMysqlDateTime(data.departureAt),
    return_at: toMysqlDateTime(data.returnAt),
    passenger: data.passengers ?? 1,
    product_id: data.product != null ? Number(data.product) : null,
    airport: clipBookingStr("airport", data.airport ?? ""),
    operator_id: Number(data.operatorId) > 0 ? Number(data.operatorId) : null,
    google_cost: data.googleCost ?? 0,
    status:
      typeof data.status === "string"
        ? mernBookingStatusToLegacy(data.status)
        : (data.status ?? 0),
    is_paid: pay,
    payment_id: clipBookingStr("payment_id", data.stripePaymentIntentId || data.squarePaymentId || ""),
    receipt_number: clipBookingStr("receipt_number", data.stripeChargeId || ""),
    price: data.totalPrice,
    promocode: clipBookingStr("promocode", data.promoCode ?? ""),
    promo_price: clipBookingStr("promo_price", String(data.promo_price ?? data.promoPrice ?? "")),
    source: clipBookingStr("source", data.source ?? "website"),
    third_party_rec: data.thirdPartyRec === true || data.thirdPartyRec === 1 ? 1 : 0,
    note_desc: clipBookingStr("note_desc", data.notes ?? ""),
    transaction_id: clipBookingStr(
      "transaction_id",
      data.transactionId || data.stripePaymentIntentId || ""
    ),
    reverse_transfer: 0,
    // When the booking was made (reports filter on it); imports may supply the original date.
    booked_at: toMysqlDateTime(data.bookedAt != null && data.bookedAt !== "" ? data.bookedAt : new Date()),
    show_status: 1,
    booking_type: "Online"
  };
};

const toPatchRow = (patch) => {
  const split =
    patch.customerName != null ? splitCustomerName(patch.customerName) : null;
  const m = {
    reference: patch.bookingRef,
    firstName: split?.firstName,
    surname: split?.surname,
    email: patch.email != null ? String(patch.email).toLowerCase() : undefined,
    contactNumber: patch.phone,
    carReg: patch.vehicleReg,
    carMake: patch.vehicleMake,
    carModel: patch.vehicleModel,
    carColour: patch.vehicleColour,
    OutTerminal: patch.departureTerminal,
    RetTerminal: patch.returnTerminal,
    OutFltNo:
      patch.flightDeparture !== undefined || patch.departureFlightNumber !== undefined
        ? pickOutFltNo(patch)
        : undefined,
    InFltNo:
      patch.flightReturn !== undefined || patch.returnFlightNumber !== undefined
        ? pickInFltNo(patch)
        : undefined,
    depart_at:
      patch.departureAt !== undefined && patch.departureAt !== null && patch.departureAt !== ""
        ? toMysqlDateTime(patch.departureAt)
        : undefined,
    return_at:
      patch.returnAt !== undefined && patch.returnAt !== null && patch.returnAt !== ""
        ? toMysqlDateTime(patch.returnAt)
        : undefined,
    passenger: patch.passengers,
    product_id: patch.product != null ? Number(patch.product) : undefined,
    airport: patch.airport,
    operator_id:
      patch.operatorId !== undefined ? (Number(patch.operatorId) > 0 ? Number(patch.operatorId) : null) : undefined,
    google_cost: patch.googleCost,
    promocode: patch.promoCode,
    source: patch.source,
    note_desc: patch.notes,
    reason:
      patch.cancellationReason !== undefined
        ? clipBookingStr("reason", patch.cancellationReason)
        : undefined,
    cancellation_fee:
      patch.cancellationFee !== undefined && patch.cancellationFee !== null && patch.cancellationFee !== ""
        ? clipBookingStr("cancellation_fee", String(patch.cancellationFee))
        : undefined
  };
  if (patch.firstName !== undefined) {
    m.firstName = clipBookingStr("firstName", patch.firstName);
  }
  if (patch.surname !== undefined) {
    m.surname = clipBookingStr("surname", patch.surname);
  }
  if (patch.bookingType !== undefined) {
    m.booking_type = clipBookingStr("booking_type", patch.bookingType);
  }
  if (patch.showStatus !== undefined) {
    m.show_status = patch.showStatus ? 1 : 0;
  }
  if (patch.status !== undefined) {
    m.status =
      typeof patch.status === "string" ? mernBookingStatusToLegacy(patch.status) : patch.status;
  }
  if (patch.paymentStatus !== undefined) {
    m.is_paid = mernPaymentToIsPaid(patch.paymentStatus);
  }
  if (patch.stripePaymentIntentId !== undefined || patch.squarePaymentId !== undefined) {
    m.payment_id = patch.stripePaymentIntentId || patch.squarePaymentId || "";
  }
  if (patch.transactionId !== undefined) {
    m.transaction_id = patch.transactionId;
  }
  if (patch.stripeChargeId !== undefined) m.receipt_number = patch.stripeChargeId;
  if (patch.totalPrice !== undefined) m.price = patch.totalPrice;
  const out = {};
  for (const [k, v] of Object.entries(m)) {
    if (v === undefined) continue;
    if (typeof v === "string" && BOOKING_STRING_MAX[k]) {
      out[k] = clipBookingStr(k, v);
    } else {
      out[k] = v;
    }
  }
  return out;
};

async function syncBookingAddons(bookingId, selectedAddons) {
  const db = getKnex();
  const bid = Number(bookingId);
  await db(T.bookingAddons).where({ booking_id: bid }).delete();
  const list = Array.isArray(selectedAddons) ? selectedAddons : [];
  for (const a of list) {
    const aid = Number(a.addonId ?? a._id);
    if (!Number.isFinite(aid)) continue;
    await db(T.bookingAddons).insert({ booking_id: bid, addon_id: aid });
  }
}

class BookingDoc {
  constructor(row, addonMap) {
    Object.assign(this, shapeBookingFromRow(row, addonMap));
    this._rawRowId = row?.id;
  }

  toObject() {
    return { ...this };
  }

  toJSON() {
    return this.toObject();
  }

  async save() {
    const db = getKnex();
    const embedded =
      typeof this.product === "object" && this.product != null && "_id" in this.product
        ? this.product
        : null;
    const productId = embedded ? Number(embedded._id) : Number(this.product || 0) || null;
    const row = toPatchRow({
      ...this,
      product: productId
    });
    if (Object.keys(row).length) {
      await db(T.bookings).where({ id: Number(this._id) }).update(row);
    }
    await syncBookingAddons(this._id, this.selectedAddons);
    const fresh = await db(T.bookings).where({ id: Number(this._id) }).first();
    const amap = await loadAddonsByBookingIds([fresh.id]);
    Object.assign(this, shapeBookingFromRow(fresh, amap));
    if (embedded) this.product = embedded;
  }
}

class BookingQuery {
  constructor(filter = {}) {
    this.filter = { ...filter };
    this._sort = null;
    this._skip = 0;
    this._limit = null;
    this._populate = null;
    this._lean = false;
  }

  populate(path, fields) {
    if (path === "product") this._populate = fields || "name";
    return this;
  }

  sort(spec) {
    this._sort = spec;
    return this;
  }

  skip(n) {
    this._skip = n;
    return this;
  }

  limit(n) {
    this._limit = n;
    return this;
  }

  lean() {
    this._lean = true;
    return this;
  }

  then(onF, onR) {
    return this.exec().then(onF, onR);
  }

  /** `find` resolves to a list; `findOne` to one booking or null, like Mongoose. */
  async exec() {
    const list = await this.execList();
    return this._single ? (list[0] ?? null) : list;
  }

  async execList() {
    const db = getKnex();
    const match = normalizeLegacyBookingFilter(this.filter);
    let q = db(T.bookings);
    applyMongoWhere(q, match, BOOKING_FILTER_COL);
    if (this._sort) {
      for (const [k, dir] of Object.entries(this._sort)) {
        const col =
          BOOKING_FILTER_COL[k] || k.replace(/([A-Z])/g, "_$1").toLowerCase().replace(/^_/, "");
        q = q.orderBy(col, dir === -1 || dir === "desc" ? "desc" : "asc");
      }
    }
    if (this._skip) q = q.offset(this._skip);
    if (this._limit != null) q = q.limit(this._limit);
    const rows = await q;
    const addonMap = await loadAddonsByBookingIds(rows.map((r) => r.id));
    let list = rows.map((r) => shapeBookingFromRow(r, addonMap));
    if (this._populate) {
      list = await embedProducts(list, this._populate);
    }
    if (this._lean) return list;
    return list.map((b, i) => {
      const doc = new BookingDoc(rows[i], addonMap);
      if (this._populate && typeof b.product === "object" && b.product) doc.product = b.product;
      return doc;
    });
  }
}

export const Booking = {
  find(filter = {}) {
    return new BookingQuery(filter);
  },

  findById(id) {
    const ctx = { populate: null, lean: false };
    return {
      populate(path, fields) {
        if (path === "product") ctx.populate = fields || "name";
        return this;
      },
      lean() {
        ctx.lean = true;
        return this;
      },
      then(onF, onR) {
        return this.exec().then(onF, onR);
      },
      async exec() {
        const db = getKnex();
        const row = await db(T.bookings).where({ id: Number(id) }).first();
        if (!row) return null;
        const addonMap = await loadAddonsByBookingIds([row.id]);
        let b = shapeBookingFromRow(row, addonMap);
        if (ctx.populate) {
          [b] = await embedProducts([b], ctx.populate);
        }
        if (ctx.lean) return b;
        const doc = new BookingDoc(row, addonMap);
        if (ctx.populate && typeof b.product === "object" && b.product) doc.product = b.product;
        return doc;
      }
    };
  },

  findOne(filter) {
    const q = new BookingQuery(filter);
    q._limit = 1;
    q._single = true;
    return q;
  },

  async create(data) {
    const db = getKnex();
    const row = toInsertRow(data);
    const ins = await db(T.bookings).insert(row);
    const id = Array.isArray(ins) ? ins[0] : ins;
    const created = await db(T.bookings).where({ id }).first();
    await syncBookingAddons(id, data.selectedAddons || []);
    const addonMap = await loadAddonsByBookingIds([id]);
    return new BookingDoc(created, addonMap);
  },

  async insertMany(items) {
    const out = [];
    for (const it of items) {
      out.push(await this.create(it));
    }
    return out;
  },

  async countDocuments(filter = {}) {
    const db = getKnex();
    let q = db(T.bookings);
    applyMongoWhere(q, normalizeLegacyBookingFilter(filter), BOOKING_FILTER_COL);
    const [r] = await q.count("* as cnt");
    return Number(r?.cnt ?? 0);
  },

  async updateMany(filter, update) {
    const set = update.$set || update;
    const db = getKnex();
    let q = db(T.bookings);
    applyMongoWhere(q, normalizeLegacyBookingFilter(filter), BOOKING_FILTER_COL);
    const patch = toPatchRow(set);
    if (Object.keys(patch).length === 0) return { modifiedCount: 0 };
    const n = await q.update(patch);
    return { modifiedCount: n };
  },

  findByIdAndUpdate(id, patch, _opts) {
    return {
      then(onF, onR) {
        return (async () => {
          const db = getKnex();
          const rowPatch = toPatchRow(patch);
          if (Object.keys(rowPatch).length) {
            await db(T.bookings).where({ id: Number(id) }).update(rowPatch);
          }
          if (patch.selectedAddons) {
            await syncBookingAddons(id, patch.selectedAddons);
          }
          const row = await db(T.bookings).where({ id: Number(id) }).first();
          if (!row) return null;
          const addonMap = await loadAddonsByBookingIds([row.id]);
          return new BookingDoc(row, addonMap);
        })().then(onF, onR);
      }
    };
  },

  async findByIdAndDelete(id) {
    const db = getKnex();
    const row = await db(T.bookings).where({ id: Number(id) }).first();
    if (!row) return null;
    const addonMap = await loadAddonsByBookingIds([row.id]);
    await db(T.bookingAddons).where({ booking_id: row.id }).delete();
    await db(T.bookings).where({ id: Number(id) }).delete();
    return new BookingDoc(row, addonMap);
  }
};
