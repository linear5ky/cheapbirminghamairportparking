import { useCallback, useEffect, useRef, useState } from "react";
import { EmptyState } from "../../components/EmptyState.jsx";
import { Spinner } from "../../components/Spinner.jsx";
import { TableRowActionsMenu } from "../../components/TableRowActionsMenu.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";

const emptyForm = {
  name: "",
  code: "",
  status: "active"
};

function ClipboardIcon({ className }) {
  return (
    <svg
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184"
      />
    </svg>
  );
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.left = "-9999px";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  document.body.removeChild(ta);
}

export const SuppliersPage = () => {
  const { token, user } = useAuth();
  const canWrite = user?.permissions?.includes("suppliers:write");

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
  const [newToken, setNewToken] = useState("");

  const [editRow, setEditRow] = useState(null);
  const [editForm, setEditForm] = useState({});

  const [deleteId, setDeleteId] = useState(null);
  const [regenId, setRegenId] = useState(null);
  const [regenToken, setRegenToken] = useState("");
  const [createTokenCopied, setCreateTokenCopied] = useState(false);
  const [regenTokenCopied, setRegenTokenCopied] = useState(false);
  const copyFlashTimer = useRef(null);

  const flashCopied = useCallback((setter) => {
    setter(true);
    if (copyFlashTimer.current) clearTimeout(copyFlashTimer.current);
    copyFlashTimer.current = setTimeout(() => {
      setter(false);
      copyFlashTimer.current = null;
    }, 2000);
  }, []);

  useEffect(() => {
    return () => {
      if (copyFlashTimer.current) clearTimeout(copyFlashTimer.current);
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (search.trim()) params.set("search", search.trim());
      const res = await api.request(`/suppliers?${params}`, {}, token);
      setRows(res.data || []);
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
    setNewToken("");
    setCreateTokenCopied(false);
    try {
      const res = await api.request(
        "/suppliers",
        {
          method: "POST",
          body: JSON.stringify(createForm)
        },
        token
      );
      setNewToken(res.plaintextAccessToken || "");
      setCreateForm(emptyForm);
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
      await api.request(
        `/suppliers/${editRow._id}`,
        {
          method: "PATCH",
          body: JSON.stringify(editForm)
        },
        token
      );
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
      await api.request(`/suppliers/${deleteId}`, { method: "DELETE" }, token);
      setDeleteId(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const doRegenerate = async () => {
    if (!regenId) return;
    setSaving(true);
    setError("");
    setRegenToken("");
    setRegenTokenCopied(false);
    try {
      const res = await api.request(`/suppliers/${regenId}/regenerate-token`, { method: "POST" }, token);
      setRegenToken(res.plaintextAccessToken || "");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (r) => {
    setEditRow(r);
    setEditForm({
      name: r.name,
      code: r.code,
      status: r.status
    });
  };

  return (
    <div className="space-y-6">
      <section className="card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Suppliers</h2>
            <p className="text-sm text-slate-600">
              Channel partners and supplier codes. Use them to tie products to reporting and external integrations.
            </p>
          </div>
          {canWrite ? (
            <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>
              Add supplier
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
              placeholder="Name or code"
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

        {loading ? <Spinner label="Loading suppliers..." /> : null}
        {error ? (
          <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
            {error}
          </p>
        ) : null}

        {!loading && !rows.length ? (
          <EmptyState title="No suppliers" subtitle="Create a supplier to attach API tokens and product codes." />
        ) : null}

        {!loading && rows.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Products</th>
                  <th className="px-3 py-2">API token</th>
                  <th className="px-3 py-2">Status</th>
                  {canWrite ? <th className="px-3 py-2 text-right">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r._id} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-medium text-slate-900">{r.name}</td>
                    <td className="px-3 py-2 font-mono text-xs">{r.code}</td>
                    <td className="px-3 py-2">{r.linkedProductCount ?? 0}</td>
                    <td className="px-3 py-2 text-slate-600">{r.hasApiToken ? "Issued" : "—"}</td>
                    <td className="px-3 py-2 capitalize">{r.status}</td>
                    {canWrite ? (
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <TableRowActionsMenu
                          align="right"
                          items={[
                            { label: "Edit", onClick: () => openEdit(r) },
                            {
                              label: "New token",
                              onClick: () => {
                                setRegenId(r._id);
                                setRegenToken("");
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
                {rows.length} of {total} (page {page})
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
            <h3 className="text-lg font-semibold">Add supplier</h3>
            {newToken ? (
              <div className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium">API access token (copy now)</p>
                  <button
                    type="button"
                    className="-m-1 flex shrink-0 items-center justify-center rounded-lg p-2 text-amber-900 transition hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    onClick={async () => {
                      try {
                        await copyTextToClipboard(newToken);
                        flashCopied(setCreateTokenCopied);
                      } catch {
                        setError("Could not copy to clipboard.");
                      }
                    }}
                    aria-label={createTokenCopied ? "Copied" : "Copy token to clipboard"}
                  >
                    <ClipboardIcon className="h-5 w-5" />
                  </button>
                </div>
                <p className="mt-2 break-all font-mono text-xs">{newToken}</p>
                {createTokenCopied ? (
                  <p className="mt-2 text-xs font-medium text-amber-800" role="status">
                    Copied to clipboard
                  </p>
                ) : null}
              </div>
            ) : null}
            <form className="mt-4 space-y-3" onSubmit={submitCreate}>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">Name</span>
                <input
                  className="input"
                  required
                  minLength={2}
                  value={createForm.name}
                  onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">Code</span>
                <input
                  className="input font-mono"
                  required
                  value={createForm.code}
                  onChange={(e) => setCreateForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                  placeholder="e.g. SP-PARKVIA"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">Status</span>
                <select
                  className="input"
                  value={createForm.status}
                  onChange={(e) => setCreateForm((f) => ({ ...f, status: e.target.value }))}
                >
                  <option value="active">active</option>
                  <option value="inactive">inactive</option>
                </select>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setCreateOpen(false);
                    setNewToken("");
                    setCreateTokenCopied(false);
                  }}
                >
                  {newToken ? "Close" : "Cancel"}
                </button>
                {!newToken ? (
                  <button type="submit" className="btn-primary" disabled={saving}>
                    {saving ? "Saving…" : "Create"}
                  </button>
                ) : null}
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {editRow && canWrite ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card max-h-[90vh] w-full max-w-lg overflow-y-auto">
            <h3 className="text-lg font-semibold">Edit supplier</h3>
            <p className="mt-1 text-xs text-slate-500">
              Changing the code updates all products that use the old code.
            </p>
            <form className="mt-4 space-y-3" onSubmit={submitEdit}>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">Name</span>
                <input
                  className="input"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">Code</span>
                <input
                  className="input font-mono"
                  required
                  value={editForm.code}
                  onChange={(e) => setEditForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">Status</span>
                <select
                  className="input"
                  value={editForm.status}
                  onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))}
                >
                  <option value="active">active</option>
                  <option value="inactive">inactive</option>
                </select>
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

      {regenId && canWrite ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card w-full max-w-md">
            <h3 className="text-lg font-semibold">Regenerate API token?</h3>
            <p className="mt-2 text-sm text-slate-600">The old token stops working immediately.</p>
            {regenToken ? (
              <div className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium">New token</p>
                  <button
                    type="button"
                    className="-m-1 flex shrink-0 items-center justify-center rounded-lg p-2 text-amber-900 transition hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    onClick={async () => {
                      try {
                        await copyTextToClipboard(regenToken);
                        flashCopied(setRegenTokenCopied);
                      } catch {
                        setError("Could not copy to clipboard.");
                      }
                    }}
                    aria-label={regenTokenCopied ? "Copied" : "Copy token to clipboard"}
                  >
                    <ClipboardIcon className="h-5 w-5" />
                  </button>
                </div>
                <p className="mt-2 break-all font-mono text-xs">{regenToken}</p>
                {regenTokenCopied ? (
                  <p className="mt-2 text-xs font-medium text-amber-800" role="status">
                    Copied to clipboard
                  </p>
                ) : null}
              </div>
            ) : null}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setRegenId(null);
                  setRegenToken("");
                  setRegenTokenCopied(false);
                }}
              >
                {regenToken ? "Close" : "Cancel"}
              </button>
              {!regenToken ? (
                <button type="button" className="btn-primary" onClick={doRegenerate} disabled={saving}>
                  Regenerate
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {deleteId && canWrite ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card w-full max-w-md">
            <h3 className="text-lg font-semibold">Delete supplier?</h3>
            <p className="mt-2 text-sm text-slate-600">Only allowed when no products use this supplier code.</p>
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
