import { useCallback, useEffect, useState } from "react";
import { EmptyState } from "../../components/EmptyState.jsx";
import { Spinner } from "../../components/Spinner.jsx";
import { TableRowActionsMenu } from "../../components/TableRowActionsMenu.jsx";
import { LIMITER_TIME_OPTIONS, limiterTimeLabel } from "../../constants/limiterTimes.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";

const emptyForm = {
  description: "",
  parked: "",
  capacity: 0,
  getLimiterTime: ""
};

function LimiterTimeSelect({ value, onChange, id }) {
  const v = value ?? "";
  const legacyOnly = Boolean(v) && !LIMITER_TIME_OPTIONS.some((o) => o.value === v);
  return (
    <select
      id={id}
      className="input"
      value={v}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">— None —</option>
      {LIMITER_TIME_OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
      {legacyOnly ? (
        <option value={v}>
          {limiterTimeLabel(v)} (stored value)
        </option>
      ) : null}
    </select>
  );
}

export const OperatorsPage = () => {
  const { token, user } = useAuth();
  const canWrite = user?.permissions?.includes("operators:write");

  const [operators, setOperators] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(emptyForm);

  const [editOp, setEditOp] = useState(null);
  const [editForm, setEditForm] = useState({});

  const [deleteId, setDeleteId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (search.trim()) params.set("search", search.trim());
      const res = await api.request(`/operators?${params}`, {}, token);
      setOperators(res.data || []);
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

  const submitCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.request(
        "/operators",
        {
          method: "POST",
          body: JSON.stringify({
            ...createForm,
            capacity: Number(createForm.capacity)
          })
        },
        token
      );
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
    if (!editOp?._id) return;
    setSaving(true);
    setError("");
    try {
      await api.request(
        `/operators/${editOp._id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            ...editForm,
            capacity: Number(editForm.capacity)
          })
        },
        token
      );
      setEditOp(null);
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
      await api.request(`/operators/${deleteId}`, { method: "DELETE" }, token);
      setDeleteId(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (op) => {
    setEditOp(op);
    setEditForm({
      description: op.description,
      parked: op.parked || "",
      capacity: op.capacity,
      getLimiterTime: op.getLimiterTime || ""
    });
  };

  return (
    <div className="space-y-6">
      <section className="card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Operators</h2>
            <p className="text-sm text-slate-600">
              Parking operators: set capacity, labels, and how arrival cut-off relates to departure times for bookings.
            </p>
          </div>
          {canWrite ? (
            <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>
              Add operator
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
              placeholder="Description, parked label, cut-off code or label"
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

        {loading ? <Spinner label="Loading operators..." /> : null}
        {error ? (
          <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
            {error}
          </p>
        ) : null}

        {!loading && !operators.length ? (
          <EmptyState title="No operators" subtitle="Add an operator to use it on operator invoices." />
        ) : null}

        {!loading && operators.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="px-3 py-2">Description</th>
                  <th className="px-3 py-2">Parked</th>
                  <th className="px-3 py-2">Capacity</th>
                  <th className="px-3 py-2">Arrival cut-off</th>
                  {canWrite ? <th className="px-3 py-2 text-right">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {operators.map((op) => (
                  <tr key={op._id} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-medium text-slate-900">{op.description}</td>
                    <td className="px-3 py-2">{op.parked || "—"}</td>
                    <td className="px-3 py-2">{op.capacity}</td>
                    <td
                      className="px-3 py-2 text-slate-800"
                      title={op.getLimiterTime ? `Stored: ${op.getLimiterTime}` : undefined}
                    >
                      {limiterTimeLabel(op.getLimiterTime)}
                    </td>
                    {canWrite ? (
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <TableRowActionsMenu
                          align="right"
                          items={[
                            { label: "Edit", onClick: () => openEdit(op) },
                            { type: "divider" },
                            { label: "Delete", danger: true, onClick: () => setDeleteId(op._id) }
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
                {operators.length} of {total} (page {page})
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
                  disabled={page * 20 >= total}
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
          <div className="card max-h-[90vh] w-full max-w-lg overflow-y-auto">
            <h3 className="text-lg font-semibold">Add operator</h3>
            <form className="mt-4 space-y-3" onSubmit={submitCreate}>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">Description</span>
                <input
                  className="input"
                  required
                  minLength={2}
                  value={createForm.description}
                  onChange={(e) => setCreateForm((f) => ({ ...f, description: e.target.value }))}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">Parked label</span>
                <input
                  className="input"
                  value={createForm.parked}
                  onChange={(e) => setCreateForm((f) => ({ ...f, parked: e.target.value }))}
                  maxLength={10}
                  placeholder="e.g. On-site"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">Capacity</span>
                <input
                  className="input"
                  type="number"
                  min={0}
                  required
                  value={createForm.capacity}
                  onChange={(e) => setCreateForm((f) => ({ ...f, capacity: e.target.value }))}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">Arrival cut-off time</span>
                <p className="mb-1 text-xs text-slate-500">
                  How arrival cut-off is calculated from the customer&apos;s departure time for capacity checks.
                </p>
                <LimiterTimeSelect
                  id="create-limiter"
                  value={createForm.getLimiterTime}
                  onChange={(next) => setCreateForm((f) => ({ ...f, getLimiterTime: next }))}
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

      {editOp && canWrite ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card max-h-[90vh] w-full max-w-lg overflow-y-auto">
            <h3 className="text-lg font-semibold">Edit operator</h3>
            <form className="mt-4 space-y-3" onSubmit={submitEdit}>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">Description</span>
                <input
                  className="input"
                  required
                  value={editForm.description}
                  onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">Parked label</span>
                <input
                  className="input"
                  value={editForm.parked}
                  onChange={(e) => setEditForm((f) => ({ ...f, parked: e.target.value }))}
                  maxLength={10}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">Capacity</span>
                <input
                  className="input"
                  type="number"
                  min={0}
                  required
                  value={editForm.capacity}
                  onChange={(e) => setEditForm((f) => ({ ...f, capacity: e.target.value }))}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">Arrival cut-off time</span>
                <p className="mb-1 text-xs text-slate-500">Choose how cut-off relates to departure time.</p>
                <LimiterTimeSelect
                  id="edit-limiter"
                  value={editForm.getLimiterTime}
                  onChange={(next) => setEditForm((f) => ({ ...f, getLimiterTime: next }))}
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" className="btn-secondary" onClick={() => setEditOp(null)}>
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
            <h3 className="text-lg font-semibold">Delete operator?</h3>
            <p className="mt-2 text-sm text-slate-600">This cannot be undone.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setDeleteId(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary bg-rose-600 hover:bg-rose-700"
                onClick={confirmDelete}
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
