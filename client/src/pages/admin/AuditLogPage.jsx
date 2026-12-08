import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";
import { Spinner } from "../../components/Spinner.jsx";

export const AuditLogPage = () => {
  const { token } = useAuth();
  const [state, setState] = useState({ loading: true, error: "", data: null });

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.request("/audit-logs?limit=100", {}, token);
        setState({ loading: false, error: "", data: res.data });
      } catch (err) {
        setState({ loading: false, error: err.message, data: null });
      }
    };
    load();
  }, [token]);

  if (state.loading) return <Spinner label="Loading audit log..." />;
  if (state.error) {
    return (
      <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
        {state.error}
      </p>
    );
  }

  const { items = [], total = 0 } = state.data || {};

  return (
    <section className="card">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-slate-900">Audit log</h2>
        <p className="text-sm text-slate-600">
          Security and compliance trail ({total} record{total === 1 ? "" : "s"}).
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr>
              <th className="px-3 py-2">Time</th>
              <th className="px-3 py-2">Actor</th>
              <th className="px-3 py-2">Action</th>
              <th className="px-3 py-2">Resource</th>
              <th className="px-3 py-2">ID</th>
            </tr>
          </thead>
          <tbody>
            {items.map((row) => (
              <tr key={row._id} className="border-t border-slate-100">
                <td className="whitespace-nowrap px-3 py-2 text-slate-600">
                  {new Date(row.createdAt).toLocaleString()}
                </td>
                <td className="px-3 py-2">
                  {row.actor ? (
                    <>
                      {row.actor.firstName} {row.actor.lastName}
                      <span className="block text-xs text-slate-500">{row.actor.email}</span>
                    </>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-3 py-2 font-mono text-xs">{row.action}</td>
                <td className="px-3 py-2">{row.resource}</td>
                <td className="max-w-[120px] truncate px-3 py-2 font-mono text-xs">{row.resourceId || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};
