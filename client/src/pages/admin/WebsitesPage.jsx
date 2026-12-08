import { ExternalLink } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState } from "../../components/EmptyState.jsx";
import { Spinner } from "../../components/Spinner.jsx";
import { TableRowActionsMenu } from "../../components/TableRowActionsMenu.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";

const PAGE_SIZE = 10;

export const WebsitesPage = () => {
  const { token, user } = useAuth();
  const canWrite = user?.permissions?.includes("websites:write");

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (search.trim()) params.set("search", search.trim());
      const res = await api.request(`/websites?${params}`, {}, token);
      setItems(res.data || []);
      setTotal(res.total ?? 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, page, search]);

  useEffect(() => {
    load();
  }, [load]);

  const confirmDelete = async () => {
    if (!deleteId) return;
    setSaving(true);
    setError("");
    try {
      await api.request(`/websites/${deleteId}`, { method: "DELETE" }, token);
      setDeleteId(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Domains</h2>
          </div>
          {canWrite ? (
            <Link to="/admin/websites/new" className="btn-primary inline-block text-center">
              Add domain
            </Link>
          ) : null}
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <label className="block min-w-[200px] flex-1">
            <span className="mb-1 block text-sm text-slate-700">Search</span>
            <input
              className="input"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  setSearch(searchInput);
                  setPage(1);
                }
              }}
              placeholder="Name, domain, code, legal name…"
            />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setSearch(searchInput);
                setPage(1);
              }}
            >
              Apply
            </button>
          </div>
        </div>

        {loading ? <Spinner label="Loading domains…" /> : null}
        {error ? (
          <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
            {error}
          </p>
        ) : null}

        {!loading && !items.length ? (
          <EmptyState title="No domains" subtitle="Add a domain to map a hostname to payments and content." />
        ) : null}

        {!loading && items.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="px-3 py-2">ID</th>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Web name</th>
                  <th className="px-3 py-2">Domain</th>
                  <th className="px-3 py-2">Legal name</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Pay redirect</th>
                  <th className="px-3 py-2">Logo file</th>
                  {canWrite ? <th className="px-3 py-2 text-right">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {items.map((w) => (
                  <tr key={w.id} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-mono text-xs text-slate-600">{w.id}</td>
                    <td className="px-3 py-2 font-medium text-slate-900">{w.code || w.shortCode || "—"}</td>
                    <td className="px-3 py-2">{w.webName}</td>
                    <td className="px-3 py-2 text-brand-800">{w.domain}</td>
                    <td className="px-3 py-2">{w.legalName || "—"}</td>
                    <td className="px-3 py-2">{w.type || "—"}</td>
                    <td className="max-w-[140px] truncate px-3 py-2 text-xs text-slate-600" title={w.paymentRedirection}>
                      {w.paymentRedirection || "—"}
                    </td>
                    <td className="max-w-[120px] truncate px-3 py-2 text-xs" title={w.logo || ""}>
                      {w.logo || "—"}
                    </td>
                    {canWrite ? (
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <TableRowActionsMenu
                          align="right"
                          items={[
                            {
                              label: "View booking page",
                              to: `/?id=${w.id}`,
                              icon: ExternalLink,
                              key: `open-${w.id}`
                            },
                            { label: "Edit", to: `/admin/websites/${w.id}/edit` },
                            { type: "divider" },
                            { label: "Delete", danger: true, onClick: () => setDeleteId(w.id) }
                          ]}
                        />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-2 flex flex-wrap items-center justify-end gap-3">
              <p className="text-xs text-slate-500">
                {items.length} of {total} (page {page})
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
                  disabled={page * PAGE_SIZE >= total}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {deleteId != null && canWrite ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card w-full max-w-md">
            <h3 className="text-lg font-semibold">Delete website?</h3>
            <p className="mt-2 text-sm text-slate-600">
              Bookings or promotions may still reference this site code. This cannot be undone.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setDeleteId(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary bg-rose-600 hover:bg-rose-700"
                disabled={saving}
                onClick={confirmDelete}
              >
                {saving ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
