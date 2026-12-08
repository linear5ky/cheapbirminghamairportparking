import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { DateField } from "../../components/DateField.jsx";
import { Spinner } from "../../components/Spinner.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";

const today = new Date().toISOString().slice(0, 10);
const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

export const PromotionsReportPage = () => {
  const { token } = useAuth();
  const [filters, setFilters] = useState({
    DateFrom: monthAgo,
    DateTo: today,
    code: "",
    agent: "",
    website: "",
    status: "",
    includeAllPromotions: false
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [rows, setRows] = useState([]);
  const [count, setCount] = useState(0);

  const run = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      params.set("DateFrom", `${filters.DateFrom}T00:00:00.000Z`);
      params.set("DateTo", `${filters.DateTo}T23:59:59.999Z`);
      if (filters.code.trim()) params.set("code", filters.code.trim());
      if (filters.agent.trim()) params.set("agent", filters.agent.trim());
      if (filters.website.trim()) params.set("website", filters.website.trim());
      if (filters.status.trim()) params.set("status", filters.status.trim());
      if (filters.includeAllPromotions) params.set("includeAllPromotions", "true");

      const res = await api.request(`/reports/promotions?${params.toString()}`, {}, token);
      setRows(res.data || []);
      setCount(res.count ?? 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, filters]);

  return (
    <div className="space-y-6">
      <div>
        <Link to="/admin/reports" className="text-sm font-medium text-brand-800 hover:underline">
          ← Reports
        </Link>
        <h1 className="mt-2 text-xl font-semibold text-slate-900">Promotion usage</h1>
        <p className="text-sm text-slate-600">
          Bookings that used a promotion code, filtered by when they were booked and optional code, agent, or site.
        </p>
      </div>

      <section className="card">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1 block text-sm text-slate-700">Booked from</span>
            <DateField
              value={filters.DateFrom}
              onChange={(v) => setFilters((f) => ({ ...f, DateFrom: v }))}
              placeholder="From"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-slate-700">Booked to</span>
            <DateField
              value={filters.DateTo}
              onChange={(v) => setFilters((f) => ({ ...f, DateTo: v }))}
              placeholder="To"
            />
          </label>
          <label className="block min-w-[120px]">
            <span className="mb-1 block text-sm text-slate-700">Code</span>
            <input
              className="input"
              value={filters.code}
              onChange={(e) => setFilters((f) => ({ ...f, code: e.target.value }))}
            />
          </label>
          <label className="block min-w-[120px]">
            <span className="mb-1 block text-sm text-slate-700">Agent</span>
            <input
              className="input"
              value={filters.agent}
              onChange={(e) => setFilters((f) => ({ ...f, agent: e.target.value }))}
              placeholder="* for any"
            />
          </label>
          <label className="block min-w-[120px]">
            <span className="mb-1 block text-sm text-slate-700">Website</span>
            <input
              className="input"
              value={filters.website}
              onChange={(e) => setFilters((f) => ({ ...f, website: e.target.value }))}
            />
          </label>
          <label className="block min-w-[140px]">
            <span className="mb-1 block text-sm text-slate-700">Booking status</span>
            <select
              className="input"
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
            >
              <option value="">Default (excl. cancelled)</option>
              <option value="*">Any non-filter</option>
              <option value="confirmed">confirmed</option>
              <option value="1">Confirmed (alternate)</option>
              <option value="new">new</option>
              <option value="completed">completed</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={filters.includeAllPromotions}
              onChange={(e) => setFilters((f) => ({ ...f, includeAllPromotions: e.target.checked }))}
            />
            Include promos without agent
          </label>
          <button type="button" className="btn-primary" onClick={run} disabled={loading}>
            Run report
          </button>
        </div>

        {loading ? <Spinner label="Loading…" /> : null}
        {error ? (
          <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
            {error}
          </p>
        ) : null}

        {!loading && rows.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="px-2 py-2">Code</th>
                  <th className="px-2 py-2">Name</th>
                  <th className="px-2 py-2">Agent</th>
                  <th className="px-2 py-2">Website</th>
                  <th className="px-2 py-2">Usages</th>
                  <th className="px-2 py-2">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={String(r.promotionId)} className="border-t border-slate-100">
                    <td className="px-2 py-2 font-mono text-xs font-semibold">{r.code}</td>
                    <td className="px-2 py-2">{r.promotionalName}</td>
                    <td className="px-2 py-2">{r.agent || "—"}</td>
                    <td className="px-2 py-2">{r.website || "—"}</td>
                    <td className="px-2 py-2">{r.usageCount}</td>
                    <td className="px-2 py-2">GBP {Number(r.revenue || 0).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-slate-500">{count} promotion row(s)</p>
          </div>
        ) : null}

        {!loading && !error && !rows.length ? (
          <p className="mt-4 text-sm text-slate-600">Run the report to load data.</p>
        ) : null}
      </section>
    </div>
  );
};
