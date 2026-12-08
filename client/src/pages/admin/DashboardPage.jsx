import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { DateField } from "../../components/DateField.jsx";
import { Spinner } from "../../components/Spinner.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";
import { StatusPill } from "../../components/StatusPill.jsx";

const STATUS_FILTER_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "new", label: "New" },
  { value: "confirmed", label: "Confirmed" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "refunded", label: "Refunded" }
];

function startOfLocalDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfLocalDay(d) {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

function isoRangeForLastDays(days) {
  const end = endOfLocalDay(new Date());
  const start = startOfLocalDay(new Date());
  start.setDate(start.getDate() - days);
  return { from: start.toISOString(), to: end.toISOString() };
}

function toInputDateValue(iso) {
  if (!iso) return "";
  const x = new Date(iso);
  const y = x.getFullYear();
  const m = String(x.getMonth() + 1).padStart(2, "0");
  const d = String(x.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function fromYmdStart(ymd) {
  if (!ymd) return null;
  const [y, mo, da] = ymd.split("-").map(Number);
  if (!y || !mo || !da) return null;
  return startOfLocalDay(new Date(y, mo - 1, da)).toISOString();
}

function fromYmdEnd(ymd) {
  if (!ymd) return null;
  const [y, mo, da] = ymd.split("-").map(Number);
  if (!y || !mo || !da) return null;
  return endOfLocalDay(new Date(y, mo - 1, da)).toISOString();
}

const chartTooltipStyle = {
  backgroundColor: "rgba(255,255,255,0.96)",
  border: "1px solid #e2e8f0",
  borderRadius: "12px",
  fontSize: "12px",
  boxShadow: "0 10px 30px rgba(15, 23, 42, 0.08)"
};

function StatCard({ label, value, hint, accent }) {
  return (
    <article
      className={`relative overflow-hidden rounded-2xl border border-slate-100 bg-white p-5 shadow-soft ${accent}`}
    >
      <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-brand-50/80" aria-hidden />
      <p className="relative text-sm font-medium text-slate-500">{label}</p>
      <p className="relative mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{value}</p>
      {hint ? <p className="relative mt-1 text-xs text-slate-500">{hint}</p> : null}
    </article>
  );
}

export const DashboardPage = () => {
  const { token } = useAuth();
  const [preset, setPreset] = useState("30d");
  const [rangeFrom, setRangeFrom] = useState(() => isoRangeForLastDays(30).from);
  const [rangeTo, setRangeTo] = useState(() => isoRangeForLastDays(30).to);
  const [status, setStatus] = useState("");
  const [state, setState] = useState({ loading: true, error: "", data: null });

  const applyPreset = useCallback((key) => {
    setPreset(key);
    if (key === "all") {
      setRangeFrom(null);
      setRangeTo(null);
      return;
    }
    const days = key === "7d" ? 7 : key === "30d" ? 30 : 90;
    const { from, to } = isoRangeForLastDays(days);
    setRangeFrom(from);
    setRangeTo(to);
  }, []);

  const metricsUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (rangeFrom) params.set("fromDate", rangeFrom);
    if (rangeTo) params.set("toDate", rangeTo);
    if (status) params.set("status", status);
    const q = params.toString();
    return q ? `/bookings/metrics?${q}` : "/bookings/metrics";
  }, [rangeFrom, rangeTo, status]);

  const fetchMetrics = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: "" }));
    try {
      const response = await api.request(metricsUrl, {}, token);
      setState({ loading: false, error: "", data: response.data });
    } catch (error) {
      setState({ loading: false, error: error.message, data: null });
    }
  }, [metricsUrl, token]);

  useEffect(() => {
    fetchMetrics();
  }, [fetchMetrics]);

  const chartDaily = state.data?.daily ?? [];
  const chartStatus = state.data?.byStatus ?? [];

  const dailyChartData = useMemo(
    () =>
      chartDaily.map((row) => ({
        ...row,
        label: new Date(`${row.date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })
      })),
    [chartDaily]
  );

  const daysWithBookings = useMemo(() => dailyChartData.filter((d) => d.bookings > 0).length, [dailyChartData]);

  const statusChartData = useMemo(
    () =>
      chartStatus.map((row) => ({
        ...row,
        label: row.status.charAt(0).toUpperCase() + row.status.slice(1)
      })),
    [chartStatus]
  );

  if (state.loading && !state.data) return <Spinner label="Loading dashboard..." />;
  if (state.error && !state.data) {
    return <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{state.error}</p>;
  }

  const totalBookings = state.data?.totalBookings ?? 0;
  const revenue = Number(state.data?.revenue ?? 0);
  const avgOrder = Number(state.data?.avgOrderValue ?? 0);
  const recent = state.data?.recent ?? [];

  return (
    <div className="space-y-8">
      <header className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-900 via-brand-700 to-brand-500 p-6 text-white shadow-soft sm:p-8">
        <div className="absolute inset-0 bg-[url('data:image/svg+xml,%3Csvg%20width%3D%2260%22%20height%3D%2260%22%20viewBox%3D%220%200%2060%2060%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cg%20fill%3D%22none%22%20fill-rule%3D%22evenodd%22%3E%3Cg%20fill%3D%22%23ffffff%22%20fill-opacity%3D%220.06%22%3E%3Cpath%20d%3D%22M36%2034v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6%2034v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6%204V0H4v4H0v2h4v4h2V6h4V4H6z%22%2F%3E%3C%2Fg%3E%3C%2Fg%3E%3C%2Fsvg%3E')] opacity-90" />
        <div className="relative">
          <p className="text-sm font-medium text-brand-100">Overview</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Dashboard</h1>
          <p className="mt-2 max-w-xl text-sm text-brand-50/90">
            Bookings, revenue, and trends for the period you select. Adjust filters to focus on a channel or time
            window.
          </p>
        </div>
      </header>

      <section className="card space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Filters</h2>
            <p className="text-xs text-slate-500">Date range applies to booking created date.</p>
          </div>
          <button
            type="button"
            className="btn-secondary self-start text-sm lg:self-auto"
            onClick={() => fetchMetrics()}
            disabled={state.loading}
          >
            {state.loading ? "Refreshing…" : "Refresh"}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { key: "7d", label: "Last 7 days" },
            { key: "30d", label: "Last 30 days" },
            { key: "90d", label: "Last 90 days" },
            { key: "all", label: "All time" }
          ].map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => applyPreset(key)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                preset === key
                  ? "bg-brand-700 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-xs font-medium text-slate-600">
            From
            <DateField
              className="mt-1"
              value={toInputDateValue(rangeFrom)}
              onChange={(ymd) => {
                setPreset("custom");
                setRangeFrom(fromYmdStart(ymd));
              }}
              placeholder="From"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            To
            <DateField
              className="mt-1"
              value={toInputDateValue(rangeTo)}
              onChange={(ymd) => {
                setPreset("custom");
                setRangeTo(fromYmdEnd(ymd));
              }}
              placeholder="To"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600 sm:col-span-2 lg:col-span-2">
            Status
            <select
              className="input mt-1"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {STATUS_FILTER_OPTIONS.map((o) => (
                <option key={o.value || "all"} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total bookings"
          value={totalBookings.toLocaleString()}
          hint="In selected period"
          accent="ring-1 ring-brand-100"
        />
        <StatCard
          label="Revenue"
          value={`GBP ${revenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          hint="Sum of booking totals"
          accent="ring-1 ring-emerald-100"
        />
        <StatCard
          label="Avg. order value"
          value={`GBP ${avgOrder.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          hint={totalBookings > 0 ? "Revenue ÷ bookings" : "No bookings in range"}
          accent="ring-1 ring-violet-100"
        />
        <StatCard
          label="Days with bookings"
          value={daysWithBookings.toLocaleString()}
          hint="Distinct days with at least one booking"
          accent="ring-1 ring-slate-100"
        />
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <div className="mb-4">
            <h3 className="text-lg font-semibold text-slate-900">Bookings over time</h3>
            <p className="text-sm text-slate-600">Daily count for the current filters</p>
          </div>
          {dailyChartData.length === 0 ? (
            <p className="rounded-xl bg-slate-50 py-12 text-center text-sm text-slate-500">
              No bookings in this range to chart.
            </p>
          ) : (
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dashBookingsFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#06b6d4" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#06b6d4" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                    width={36}
                  />
                  <Tooltip
                    contentStyle={chartTooltipStyle}
                    formatter={(value) => [value, "Bookings"]}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.date ?? ""}
                  />
                  <Area
                    type="monotone"
                    dataKey="bookings"
                    stroke="#0e7490"
                    strokeWidth={2}
                    fill="url(#dashBookingsFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card">
          <div className="mb-4">
            <h3 className="text-lg font-semibold text-slate-900">By status</h3>
            <p className="text-sm text-slate-600">Volume in the selected period</p>
          </div>
          {statusChartData.length === 0 ? (
            <p className="rounded-xl bg-slate-50 py-12 text-center text-sm text-slate-500">
              No data for this filter.
            </p>
          ) : (
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusChartData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fill: "#64748b", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                    width={36}
                  />
                  <Tooltip
                    contentStyle={chartTooltipStyle}
                    formatter={(value) => [value, "Bookings"]}
                  />
                  <Bar dataKey="count" fill="#0e7490" radius={[6, 6, 0, 0]} name="Bookings" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      <section className="card">
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Recent bookings</h3>
            <p className="text-sm text-slate-600">Latest rows matching your filters (up to 8)</p>
          </div>
        </div>
        {recent.length === 0 ? (
          <p className="rounded-xl bg-slate-50 py-10 text-center text-sm text-slate-500">No bookings to show.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-100">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {recent.map((booking) => (
                  <tr key={booking._id} className="transition hover:bg-slate-50/80">
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">{booking.bookingRef}</td>
                    <td className="px-4 py-3 text-slate-700">{booking.customerName}</td>
                    <td className="px-4 py-3 text-slate-600">{booking.product?.name || "N/A"}</td>
                    <td className="px-4 py-3">
                      <StatusPill value={booking.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-slate-900">
                      GBP {Number(booking.totalPrice ?? 0).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
