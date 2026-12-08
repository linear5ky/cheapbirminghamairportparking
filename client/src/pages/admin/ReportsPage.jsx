import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";
import { DateField } from "../../components/DateField.jsx";
import { Spinner } from "../../components/Spinner.jsx";

const today = new Date().toISOString().slice(0, 10);
const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

export const ReportsPage = () => {
  const { token } = useAuth();
  const [filters, setFilters] = useState({
    fromDate: weekAgo,
    toDate: today,
    airport: "",
    anchor: "departure",
    status: "",
    source: ""
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState({
    performance: [],
    refunds: { count: 0, totalRefund: 0 },
    departureReturn: [],
    passengerVolume: [],
    performanceByAirport: [],
    bookings: { count: 0, data: [] }
  });

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (filters.fromDate) params.set("fromDate", `${filters.fromDate}T00:00:00.000Z`);
    if (filters.toDate) params.set("toDate", `${filters.toDate}T23:59:59.999Z`);
    if (filters.airport.trim()) params.set("airport", filters.airport.trim());
    if (filters.status.trim()) params.set("status", filters.status.trim());
    if (filters.source.trim()) params.set("source", filters.source.trim());
    params.set("anchor", filters.anchor);
    return params.toString();
  }, [filters]);

  const runReports = async () => {
    setLoading(true);
    setError("");
    try {
      const [performance, refunds, departureReturn, passengerVolume, performanceByAirport, bookings] = await Promise.all([
        api.request(`/reports/performance?${queryString}`, {}, token),
        api.request(`/reports/refunds?${queryString}`, {}, token),
        api.request(`/reports/departure-return?${queryString}`, {}, token),
        api.request(`/reports/passenger-volume?${queryString}`, {}, token),
        api.request(`/reports/performance-by-airport?${queryString}`, {}, token),
        api.request(`/reports/bookings?${queryString}`, {}, token)
      ]);
      setResult({
        performance: performance.data,
        refunds: {
          count: refunds.count,
          totalRefund: refunds.totalRefund
        },
        departureReturn: departureReturn.data,
        passengerVolume: passengerVolume.data,
        performanceByAirport: performanceByAirport.data,
        bookings: { count: bookings.count, data: bookings.data || [] }
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="card">
        <p className="mb-4 text-sm">
          <Link to="/admin/reports/promotions" className="font-medium text-brand-800 hover:underline">
            Promotion usage report
          </Link>
          <span className="text-slate-600"> — bookings by promo code and date range.</span>
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1 block text-sm text-slate-700">From date</span>
            <DateField
              value={filters.fromDate}
              onChange={(v) => setFilters((prev) => ({ ...prev, fromDate: v }))}
              placeholder="From"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-slate-700">To date</span>
            <DateField
              value={filters.toDate}
              onChange={(v) => setFilters((prev) => ({ ...prev, toDate: v }))}
              placeholder="To"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-slate-700">Airport (optional)</span>
            <input
              className="input"
              value={filters.airport}
              onChange={(e) => setFilters((prev) => ({ ...prev, airport: e.target.value }))}
              placeholder="e.g. Luton"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-slate-700">Booking status (optional)</span>
            <select
              className="input"
              value={filters.status}
              onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}
            >
              <option value="">Any</option>
              <option value="new">New</option>
              <option value="confirmed">Confirmed</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="refunded">Refunded</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-slate-700">Channel (optional)</span>
            <select
              className="input"
              value={filters.source}
              onChange={(e) => setFilters((prev) => ({ ...prev, source: e.target.value }))}
            >
              <option value="">Any</option>
              <option value="website">Website</option>
              <option value="admin">Admin</option>
              <option value="agent">Agent</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-slate-700">Passenger buckets</span>
            <select
              className="input"
              value={filters.anchor}
              onChange={(e) => setFilters((prev) => ({ ...prev, anchor: e.target.value }))}
            >
              <option value="departure">By departure time</option>
              <option value="return">By return time</option>
            </select>
          </label>
          <button type="button" className="btn-primary" onClick={runReports}>
            Run reports
          </button>
        </div>
        {loading ? <Spinner label="Calculating reports..." /> : null}
        {error ? (
          <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      <section className="card">
        <h3 className="text-lg font-semibold text-slate-900">Bookings in range</h3>
        <p className="mb-3 text-sm text-slate-600">
          Up to 500 rows matching created date, optional airport, status, and channel ({result.bookings.count} returned).
        </p>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="px-3 py-2">Ref</th>
                <th className="px-3 py-2">Customer</th>
                <th className="px-3 py-2">Airport</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Channel</th>
                <th className="px-3 py-2">Total</th>
                <th className="px-3 py-2">Created</th>
              </tr>
            </thead>
            <tbody>
              {result.bookings.data.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                    No bookings match these filters.
                  </td>
                </tr>
              ) : null}
              {result.bookings.data.map((row) => (
                <tr key={row._id} className="border-t border-slate-100">
                  <td className="px-3 py-2 font-mono text-xs">{row.bookingRef}</td>
                  <td className="px-3 py-2">{row.customerName}</td>
                  <td className="px-3 py-2">{row.airport}</td>
                  <td className="px-3 py-2">{row.status}</td>
                  <td className="px-3 py-2">{row.source}</td>
                  <td className="px-3 py-2">GBP {Number(row.totalPrice || 0).toFixed(2)}</td>
                  <td className="px-3 py-2 text-xs text-slate-600">
                    {row.createdAt ? new Date(row.createdAt).toLocaleString() : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {result.performance.map((item) => (
          <article key={item.source} className="card">
            <p className="text-sm uppercase tracking-wide text-slate-500">{item.source}</p>
            <h3 className="mt-2 text-2xl font-bold">{item.bookings} bookings</h3>
            <p className="mt-1 text-sm text-slate-600">Revenue GBP {item.revenue.toFixed(2)}</p>
            <p className="text-sm text-slate-600">Avg ticket GBP {item.avgTicket.toFixed(2)}</p>
          </article>
        ))}

        <article className="card">
          <p className="text-sm uppercase tracking-wide text-slate-500">Refunds</p>
          <h3 className="mt-2 text-2xl font-bold">{result.refunds.count}</h3>
          <p className="mt-1 text-sm text-slate-600">Total GBP {result.refunds.totalRefund.toFixed(2)}</p>
        </article>
      </section>

      <section className="card">
        <h3 className="text-lg font-semibold text-slate-900">Airport × channel</h3>
        <p className="mb-3 text-sm text-slate-600">Bookings and revenue by airport and source (website / admin / agent).</p>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="px-3 py-2">Airport</th>
                <th className="px-3 py-2">Source</th>
                <th className="px-3 py-2">Bookings</th>
                <th className="px-3 py-2">Passengers</th>
                <th className="px-3 py-2">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {result.performanceByAirport.map((row, idx) => (
                <tr key={`${row.airport}-${row.source}-${idx}`} className="border-t border-slate-100">
                  <td className="px-3 py-2">{row.airport}</td>
                  <td className="px-3 py-2">{row.source}</td>
                  <td className="px-3 py-2">{row.bookings}</td>
                  <td className="px-3 py-2">{row.passengers}</td>
                  <td className="px-3 py-2">GBP {row.revenue.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h3 className="text-lg font-semibold text-slate-900">Hourly passenger volume</h3>
        <p className="mb-3 text-sm text-slate-600">
          Sums passengers and bookings per clock hour on {filters.anchor === "return" ? "return" : "departure"}.
        </p>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="px-3 py-2">Hour</th>
                <th className="px-3 py-2">Passengers</th>
                <th className="px-3 py-2">Bookings</th>
                <th className="px-3 py-2">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {result.passengerVolume.map((row) => (
                <tr key={row.bucket} className="border-t border-slate-100">
                  <td className="px-3 py-2 font-mono text-xs">{row.bucket}</td>
                  <td className="px-3 py-2">{row.passengers}</td>
                  <td className="px-3 py-2">{row.bookings}</td>
                  <td className="px-3 py-2">GBP {row.revenue.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h3 className="text-lg font-semibold text-slate-900">Departure / return trend</h3>
        <p className="mb-3 text-sm text-slate-600">Daily operational view for bookings, departures and returns.</p>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Booked</th>
                <th className="px-3 py-2">Departure</th>
                <th className="px-3 py-2">Return</th>
                <th className="px-3 py-2">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {result.departureReturn.map((row) => (
                <tr key={row.date} className="border-t border-slate-100">
                  <td className="px-3 py-2">{row.date}</td>
                  <td className="px-3 py-2">{row.booked}</td>
                  <td className="px-3 py-2">{row.departure}</td>
                  <td className="px-3 py-2">{row.returned}</td>
                  <td className="px-3 py-2">GBP {row.revenue.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
