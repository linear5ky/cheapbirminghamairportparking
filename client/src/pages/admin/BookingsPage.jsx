import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { DateField } from "../../components/DateField.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { Spinner } from "../../components/Spinner.jsx";
import { StatusPill } from "../../components/StatusPill.jsx";
import { ViewBookingModal } from "../../components/ViewBookingModal.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";

const STATUS_OPTIONS = [
  { value: "", label: "All" },
  { value: "new", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "no_show", label: "No Show" },
  { value: "refunded", label: "Refund" }
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function pad2(n) {
  return String(n).padStart(2, "0");
}

/** Legacy `reports/bookings/get` admin rows use `date("d-M-Y H:i:s", ...)`. */
function formatLegacyBookingDateTime(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return `${pad2(d.getDate())}-${MONTHS[d.getMonth()]}-${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

function bookingStatusLabel(status) {
  const s = String(status || "").toLowerCase();
  if (s === "new") return "Pending";
  if (s === "completed") return "Completed";
  if (s === "confirmed") return "Confirmed";
  if (s === "cancelled") return "Cancelled";
  if (s === "no_show") return "No Show";
  if (s === "refunded") return "Refund";
  return status || "—";
}

function airportCarParkLabel(booking) {
  const sup = String(booking.product?.supplierCode || "").trim();
  const name = String(booking.product?.name || "").trim();
  if (sup && name) return { line1: sup, line2: name };
  if (name) return { line1: name, line2: "" };
  return { line1: "—", line2: "" };
}

function formatAmount(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return n.toFixed(2);
}

const LIMIT_OPTIONS = [10, 25, 50, 100];

const emptyFilters = {
  bookingRef: "",
  surname: "",
  vehicleReg: "",
  email: "",
  status: "",
  airport: "",
  website: "",
  contactNumber: "",
  dateFrom: "",
  dateTo: "",
  dateField: "booking",
  q: ""
};

function appendFilterParams(params, f) {
  const t = (v) => String(v ?? "").trim();
  if (t(f.bookingRef)) params.set("bookingRef", t(f.bookingRef));
  if (t(f.surname)) params.set("surname", t(f.surname));
  if (t(f.vehicleReg)) params.set("vehicleReg", t(f.vehicleReg));
  if (t(f.email)) params.set("email", t(f.email));
  if (t(f.status)) params.set("status", t(f.status));
  if (t(f.airport)) params.set("airport", t(f.airport));
  if (t(f.website)) params.set("website", t(f.website));
  if (t(f.contactNumber)) params.set("contactNumber", t(f.contactNumber));
  if (t(f.dateFrom)) params.set("dateFrom", t(f.dateFrom));
  if (t(f.dateTo)) params.set("dateTo", t(f.dateTo));
  const df = t(f.dateField) || "booking";
  if (t(f.dateFrom) && t(f.dateTo)) params.set("dateField", df);
  if (t(f.q)) params.set("q", t(f.q));
}

/** @param {{ variant?: "all" | "supplier" }} props */
export const BookingsPage = ({ variant = "all" }) => {
  const supplierOnly = variant === "supplier";
  const location = useLocation();
  const navigate = useNavigate();
  const { token, user } = useAuth();
  const supplierUser = user?.role === "supplier";
  const lockedAirport =
    supplierUser && user?.airport && String(user.airport).trim() !== "*"
      ? String(user.airport).trim()
      : "";
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(emptyFilters);
  const [applied, setApplied] = useState(emptyFilters);
  const [supplierCodes, setSupplierCodes] = useState([]);
  const [websites, setWebsites] = useState([]);
  const [flashMessage, setFlashMessage] = useState("");
  const [viewBookingId, setViewBookingId] = useState(null);
  const canStaffWrite = user?.role === "admin" || user?.role === "operator";

  useEffect(() => {
    const msg = location.state?.flashMessage;
    if (typeof msg !== "string" || !msg.trim()) return;
    setFlashMessage(msg.trim());
    navigate(`${location.pathname}${location.search || ""}`, { replace: true, state: null });
  }, [location, navigate]);

  const loadMeta = useCallback(async () => {
    if (!token) {
      setSupplierCodes([]);
      setWebsites([]);
      return;
    }
    if (supplierUser) {
      setSupplierCodes(lockedAirport ? [lockedAirport] : []);
      setWebsites([]);
      return;
    }
    try {
      const [codesRes, sitesRes] = await Promise.all([
        api.request("/bookings/admin/supplier-codes", {}, token),
        api.request("/websites?limit=100&page=1", {}, token)
      ]);
      setSupplierCodes(Array.isArray(codesRes.data) ? codesRes.data : []);
      setWebsites(Array.isArray(sitesRes.data) ? sitesRes.data : []);
    } catch {
      setSupplierCodes([]);
      setWebsites([]);
    }
  }, [token, supplierUser, lockedAirport]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit)
      });
      appendFilterParams(params, applied);
      if (supplierOnly) params.set("thirdPartyOnly", "true");
      const res = await api.request(`/bookings?${params}`, {}, token);
      setItems(Array.isArray(res.data) ? res.data : []);
      setTotal(Number(res.total ?? 0));
    } catch (err) {
      setError(err.message);
      setItems([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [token, page, limit, applied, supplierOnly]);

  useEffect(() => {
    load();
  }, [load]);

  const setField = (key, value) => setDraft((d) => ({ ...d, [key]: value }));

  const runSearch = (e) => {
    e?.preventDefault();
    setApplied({ ...draft });
    setPage(1);
  };

  const clearFilters = () => {
    const base = lockedAirport ? { ...emptyFilters, airport: lockedAirport } : emptyFilters;
    setDraft(base);
    setApplied(base);
    setPage(1);
  };

  return (
    <section className="card min-w-0 overflow-hidden">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-500">
            <Link to="/admin" className="text-brand-800 hover:underline">
              Home
            </Link>
            <span className="mx-2 text-slate-300">/</span>
            <span>Bookings</span>
            <span className="mx-2 text-slate-300">/</span>
            <span className="text-slate-600">{supplierOnly ? "Supplier bookings" : "Bookings report"}</span>
          </p>
          <h2 className="mt-1 text-lg font-semibold text-slate-900">
            {supplierOnly ? "Supplier bookings" : "Bookings"}
          </h2>
          <p className="text-sm text-slate-600">
            {supplierOnly
              ? "Bookings created via supplier or channel APIs."
              : "Track status, customer details, and revenue."}
          </p>
        </div>
        <div className="flex w-full shrink-0 justify-end sm:w-auto">
          {!supplierOnly ? (
            <Link to="/admin/bookings/new" className="btn-primary shrink-0 text-sm">
              Add booking
            </Link>
          ) : (
            <Link to="/admin/bookings" className="btn-secondary shrink-0 text-sm">
              All bookings
            </Link>
          )}
        </div>
      </div>

      {flashMessage ? (
        <div
          className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          role="status"
        >
          <span>{flashMessage}</span>
          <button
            type="button"
            className="shrink-0 rounded-lg px-2 py-0.5 text-emerald-800 hover:bg-emerald-100"
            onClick={() => setFlashMessage("")}
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      ) : null}

      <div className="mb-6 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
        <h3 className="text-sm font-semibold text-slate-800">Search filter</h3>
        <form className="mt-4 space-y-4" onSubmit={runSearch}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Booking reference</span>
              <input
                type="text"
                className="input mt-1"
                value={draft.bookingRef}
                onChange={(e) => setField("bookingRef", e.target.value)}
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Surname</span>
              <input
                type="text"
                className="input mt-1"
                placeholder="Matches surname or first name"
                value={draft.surname}
                onChange={(e) => setField("surname", e.target.value)}
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Car registration</span>
              <input
                type="text"
                className="input mt-1"
                value={draft.vehicleReg}
                onChange={(e) => setField("vehicleReg", e.target.value)}
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Email</span>
              <input
                type="text"
                className="input mt-1"
                autoComplete="off"
                value={draft.email}
                onChange={(e) => setField("email", e.target.value)}
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Status</span>
              <select
                className="input mt-1"
                value={draft.status}
                onChange={(e) => setField("status", e.target.value)}
              >
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.label} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Airport</span>
              <select
                className="input mt-1"
                value={lockedAirport || draft.airport}
                disabled={Boolean(lockedAirport)}
                title={lockedAirport ? "Fixed to your account airport" : undefined}
                onChange={(e) => setField("airport", e.target.value)}
              >
                <option value="">All</option>
                {supplierCodes.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Website</span>
              <select
                className="input mt-1"
                value={draft.website}
                onChange={(e) => setField("website", e.target.value)}
              >
                <option value="">All</option>
                {websites
                  .filter((w) => String(w.domain || "").trim())
                  .map((w) => (
                    <option key={w.id} value={String(w.domain).trim()}>
                      {w.domain}
                    </option>
                  ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Contact number</span>
              <input
                type="text"
                className="input mt-1"
                value={draft.contactNumber}
                onChange={(e) => setField("contactNumber", e.target.value)}
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Date from</span>
              <DateField
                className="mt-1"
                value={draft.dateFrom}
                onChange={(v) => setField("dateFrom", v)}
                placeholder="From"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Date to</span>
              <DateField
                className="mt-1"
                value={draft.dateTo}
                onChange={(v) => setField("dateTo", v)}
                placeholder="To"
              />
            </label>
            <div className="block text-sm sm:col-span-2">
              <span className="font-medium text-slate-700">Apply dates to</span>
              <div className="mt-2 flex flex-wrap gap-4">
                <label className="inline-flex items-center gap-2 text-slate-700">
                  <input
                    type="radio"
                    name="dateField"
                    checked={draft.dateField === "booking"}
                    onChange={() => setField("dateField", "booking")}
                  />
                  Booking
                </label>
                <label className="inline-flex items-center gap-2 text-slate-700">
                  <input
                    type="radio"
                    name="dateField"
                    checked={draft.dateField === "departure"}
                    onChange={() => setField("dateField", "departure")}
                  />
                  Departure
                </label>
                <label className="inline-flex items-center gap-2 text-slate-700">
                  <input
                    type="radio"
                    name="dateField"
                    checked={draft.dateField === "return"}
                    onChange={() => setField("dateField", "return")}
                  />
                  Return
                </label>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
            <label className="block min-w-[200px] flex-1 text-sm">
              <span className="font-medium text-slate-700">Search in results</span>
              <input
                type="search"
                className="input mt-1"
                placeholder="Reference, name, email, reg, phone…"
                value={draft.q}
                onChange={(e) => setField("q", e.target.value)}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn-primary">
                Search
              </button>
              <button type="button" className="btn-secondary" onClick={clearFilters}>
                Clear
              </button>
            </div>
          </div>
        </form>
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-slate-600">
          Show
          <select
            className="input py-1 text-sm"
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value));
              setPage(1);
            }}
          >
            {LIMIT_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          entries
        </label>
      </div>

      {loading ? <Spinner label="Loading bookings..." /> : null}
      {error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
          {error}
        </p>
      ) : null}

      {!loading && !items.length && total === 0 ? (
        <EmptyState title="No bookings match" subtitle="Adjust filters or clear them to see more rows." />
      ) : null}

      {!loading && !items.length && total > 0 ? (
        <p className="text-sm text-slate-600">
          No bookings on this page.{" "}
          <button type="button" className="font-medium text-brand-800 underline" onClick={() => setPage(1)}>
            Go to first page
          </button>
        </p>
      ) : null}

      {!loading && items.length ? (
        <>
          <div className="min-w-0 w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg border border-slate-100 [-webkit-overflow-scrolling:touch]">
            <table className="w-full min-w-max border-collapse text-sm">
              <thead className="text-left text-slate-500">
                <tr>
                  {supplierOnly ? (
                    <>
                      <th className="px-3 py-2">Product</th>
                      <th className="px-3 py-2">Ref</th>
                      <th className="px-3 py-2">Customer</th>
                      <th className="px-3 py-2">Entry</th>
                      <th className="px-3 py-2">Return</th>
                      <th className="px-3 py-2">Vehicle</th>
                      <th className="px-3 py-2">Passengers</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Amount</th>
                      <th className="px-3 py-2 w-[100px]">Actions</th>
                    </>
                  ) : (
                    <>
                      <th className="px-3 py-2">Reference</th>
                      <th className="px-3 py-2">Website</th>
                      <th className="px-3 py-2">Airport / car park</th>
                      <th className="px-3 py-2">Customer</th>
                      <th className="px-3 py-2">Booked at</th>
                      <th className="px-3 py-2">Depart</th>
                      <th className="px-3 py-2">Return</th>
                      <th className="px-3 py-2">Amount</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Operator</th>
                      <th className="px-3 py-2 w-[100px]">Actions</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {items.map((booking) => {
                  const park = airportCarParkLabel(booking);
                  const typeStr = String(booking.bookingType || "Online").trim() || "Online";
                  const typeOnline = typeStr.toLowerCase() === "online";
                  return (
                    <tr key={booking._id} className="border-t border-slate-100">
                      {supplierOnly ? (
                        <>
                          <td className="px-3 py-2">
                            <p className="font-mono text-xs text-slate-600">{booking.product?.code || "—"}</p>
                            <p className="font-medium">{booking.product?.name || "—"}</p>
                          </td>
                          <td className="px-3 py-2 font-medium">{booking.bookingRef}</td>
                          <td className="px-3 py-2">
                            <p className="font-medium">{booking.customerName}</p>
                            <p className="text-xs text-slate-500">{booking.email}</p>
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">{formatLegacyBookingDateTime(booking.departureAt)}</td>
                          <td className="px-3 py-2 whitespace-nowrap">{formatLegacyBookingDateTime(booking.returnAt)}</td>
                          <td className="px-3 py-2">
                            <p className="text-xs text-slate-700">
                              {[booking.vehicleMake, booking.vehicleModel].filter(Boolean).join(" ").trim() || "—"}
                            </p>
                            <p className="font-mono text-xs text-slate-600">{booking.vehicleReg || "—"}</p>
                          </td>
                          <td className="px-3 py-2">{booking.passengers ?? "—"}</td>
                          <td className="px-3 py-2">
                            <StatusPill value={booking.status} label={bookingStatusLabel(booking.status)} />
                          </td>
                          <td className="px-3 py-2">{formatAmount(booking.totalPrice)}</td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <button
                              type="button"
                              className="btn-secondary px-3 py-1.5 text-xs font-semibold shadow-sm"
                              onClick={() => setViewBookingId(booking._id)}
                            >
                              View
                            </button>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="px-3 py-2 font-medium">{booking.bookingRef}</td>
                          <td className="px-3 py-2 break-all">{booking.source || "—"}</td>
                          <td className="px-3 py-2">
                            <p className="font-medium">{park.line1}</p>
                            {park.line2 ? <p className="text-xs text-slate-600">{park.line2}</p> : null}
                          </td>
                          <td className="px-3 py-2 font-medium">{booking.customerName || "—"}</td>
                          <td className="px-3 py-2 whitespace-nowrap">{formatLegacyBookingDateTime(booking.bookedAt)}</td>
                          <td className="px-3 py-2 whitespace-nowrap">{formatLegacyBookingDateTime(booking.departureAt)}</td>
                          <td className="px-3 py-2 whitespace-nowrap">{formatLegacyBookingDateTime(booking.returnAt)}</td>
                          <td className="px-3 py-2">{formatAmount(booking.totalPrice)}</td>
                          <td className="px-3 py-2">
                            <StatusPill value={booking.status} label={bookingStatusLabel(booking.status)} />
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`rounded-full px-2 py-1 text-xs font-semibold ${
                                typeOnline ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {typeStr}
                            </span>
                          </td>
                          <td className="px-3 py-2">{booking.operatorName || "—"}</td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <button
                              type="button"
                              className="btn-secondary px-3 py-1.5 text-xs font-semibold shadow-sm"
                              onClick={() => setViewBookingId(booking._id)}
                            >
                              View
                            </button>
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-end gap-3">
            <p className="text-xs text-slate-500">
              Showing {(page - 1) * limit + 1} to {Math.min(page * limit, total)} of {total} (page {page})
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-secondary text-sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn-secondary text-sm"
                disabled={page * limit >= total}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </>
      ) : null}

      <ViewBookingModal
        open={viewBookingId != null}
        bookingId={viewBookingId}
        token={token}
        canStaffWrite={canStaffWrite}
        onClose={() => setViewBookingId(null)}
        onUpdated={() => load()}
      />
    </section>
  );
};
