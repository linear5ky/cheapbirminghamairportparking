import { useCallback, useEffect, useState } from "react";
import { EmptyState } from "../../components/EmptyState.jsx";
import { Spinner } from "../../components/Spinner.jsx";
import { TableRowActionsMenu } from "../../components/TableRowActionsMenu.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";

const emptyForm = { agent: "" };

export const AgentsPage = () => {
  const { token, user } = useAuth();
  const canWrite = user?.permissions?.includes("agents:write");

  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(emptyForm);

  const [editRow, setEditRow] = useState(null);
  const [editForm, setEditForm] = useState({});

  const [deleteId, setDeleteId] = useState(null);

  const PAGE_SIZE = 20;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (search.trim()) params.set("search", search.trim());
      const res = await api.request(`/agents?${params}`, {}, token);
      setRows(Array.isArray(res.data) ? res.data : []);
      setTotal(Number(res.total ?? 0));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, page, search]);

  useEffect(() => {
    load();
  }, [load]);

  const submitCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.request("/agents", { method: "POST", body: JSON.stringify(createForm) }, token);
      setCreateForm(emptyForm);
      setCreateOpen(false);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const submitEdit = async (e) => {
    e.preventDefault();
    if (!editRow?._id) return;
    setSaving(true);
    setError("");
    try {
      await api.request(`/agents/${editRow._id}`, { method: "PATCH", body: JSON.stringify(editForm) }, token);
      setEditRow(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    setSaving(true);
    setError("");
    try {
      await api.request(`/agents/${deleteId}`, { method: "DELETE" }, token);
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
            <h2 className="text-lg font-semibold text-slate-900">Agents</h2>
            <p className="text-sm text-slate-600">
              Sales or affiliate partners. Promotion codes can be linked to an agent for reporting.
            </p>
          </div>
          {canWrite ? (
            <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>
              Add agent
            </button>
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
              placeholder="Agent name"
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

        {loading ? <Spinner label="Loading agents..." /> : null}
        {error ? (
          <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
            {error}
          </p>
        ) : null}

        {!loading && !rows.length ? (
          <EmptyState title="No agents" subtitle="Create an agent, then attach it when adding promotion codes." />
        ) : null}

        {!loading && rows.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">ID</th>
                  {canWrite ? <th className="px-3 py-2 text-right">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r._id} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-medium text-slate-900">{r.agent}</td>
                    <td className="px-3 py-2 font-mono text-xs text-slate-600">{r._id}</td>
                    {canWrite ? (
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <TableRowActionsMenu
                          align="right"
                          items={[
                            {
                              label: "Edit",
                              onClick: () => {
                                setEditRow(r);
                                setEditForm({ agent: r.agent });
                              }
                            },
                            { type: "divider" },
                            { label: "Delete", danger: true, onClick: () => setDeleteId(r._id) }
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
                Showing {rows.length} of {total} (page {page})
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

      {createOpen && canWrite ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card w-full max-w-md">
            <h3 className="text-lg font-semibold">Add agent</h3>
            <form className="mt-4 space-y-3" onSubmit={submitCreate}>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">Agent name</span>
                <input
                  className="input"
                  required
                  minLength={2}
                  value={createForm.agent}
                  onChange={(e) => setCreateForm({ agent: e.target.value })}
                  placeholder="e.g. Partner site A"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? "Saving…" : "Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {editRow && canWrite ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card w-full max-w-md">
            <h3 className="text-lg font-semibold">Edit agent</h3>
            <form className="mt-4 space-y-3" onSubmit={submitEdit}>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">Agent name</span>
                <input
                  className="input"
                  required
                  minLength={2}
                  value={editForm.agent}
                  onChange={(e) => setEditForm({ agent: e.target.value })}
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" className="btn-secondary" onClick={() => setEditRow(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {deleteId && canWrite ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card w-full max-w-md">
            <h3 className="text-lg font-semibold">Delete agent?</h3>
            <p className="mt-2 text-sm text-slate-600">
              Existing promotion rows keep their stored agent text; only the directory entry is removed.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setDeleteId(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary bg-rose-600 hover:bg-rose-700"
                onClick={confirmDelete}
                disabled={saving}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
