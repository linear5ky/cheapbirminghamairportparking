import { useCallback, useEffect, useMemo, useState } from "react";
import { EmptyState } from "../../components/EmptyState.jsx";
import { PasswordInput } from "../../components/PasswordInput.jsx";
import { Spinner } from "../../components/Spinner.jsx";
import { TableRowActionsMenu } from "../../components/TableRowActionsMenu.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";

/** Roles available when creating users (slug → API value). */
const USER_ROLE_OPTIONS = [
  { value: "admin", label: "Admin" },
  { value: "operator", label: "Operator" },
  { value: "agent", label: "Affiliate / agent" },
  { value: "driver", label: "Driver" },
  { value: "supplier", label: "Supplier" }
];

/** Non-admin logins only see their operator/airport (server utils/staffScope.js); warn when neither is set. */
const scopeHint = (form) =>
  form.role !== "admin" && form.role !== "supplier" && (form.airport || "*") === "*" && (form.operatorId || "*") === "*" ? (
    <span className="mt-1 block text-xs text-amber-700">
      Set an operator or airport below. Without one, this login sees no bookings.
    </span>
  ) : null;

const roleLabel = (slug) => USER_ROLE_OPTIONS.find((r) => r.value === slug)?.label ?? slug;

const statuses = ["active", "inactive", "pending"];
const PAGE_SIZE = 10;

const emptyCreate = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  password: "",
  role: "agent",
  status: "active",
  airport: "*",
  operatorId: "*"
};

const modalFieldClass = "block";

export const UsersPage = () => {
  const { token, user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [websiteOptions, setWebsiteOptions] = useState([]);
  const [operatorOptions, setOperatorOptions] = useState([]);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(emptyCreate);
  const [createError, setCreateError] = useState("");

  const [editUser, setEditUser] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [editError, setEditError] = useState("");

  const [resetUserId, setResetUserId] = useState(null);
  const [resetPassword, setResetPassword] = useState("");

  const [deleteUserId, setDeleteUserId] = useState(null);

  const sortedWebsites = useMemo(
    () =>
      [...websiteOptions].sort((a, b) =>
        String(a.shortCode || "").localeCompare(String(b.shortCode || ""), undefined, { sensitivity: "base" })
      ),
    [websiteOptions]
  );

  const sortedOperators = useMemo(
    () =>
      [...operatorOptions].sort((a, b) =>
        String(a.description || "").localeCompare(String(b.description || ""), undefined, { sensitivity: "base" })
      ),
    [operatorOptions]
  );

  const editRoleOptions = useMemo(() => {
    const r = editForm.role;
    if (!r || USER_ROLE_OPTIONS.some((o) => o.value === r)) return USER_ROLE_OPTIONS;
    return [...USER_ROLE_OPTIONS, { value: r, label: `${r} (legacy)` }];
  }, [editForm.role]);

  const operatorLabel = useCallback(
    (id) => {
      if (id === "*" || id === undefined || id === null || String(id).trim() === "") return "ALL";
      const op = operatorOptions.find((o) => String(o._id) === String(id));
      return op?.description || String(id);
    },
    [operatorOptions]
  );

  const airportLabel = useCallback(
    (code) => {
      if (code === "*" || !code) return "ALL";
      const w = websiteOptions.find((x) => String(x.shortCode) === String(code));
      return w ? `${w.airportName || w.webName || ""} (${w.shortCode})`.trim() : String(code);
    },
    [websiteOptions]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (search.trim()) params.set("search", search.trim());
      const res = await api.request(`/users?${params}`, {}, token);
      setUsers(res.data || []);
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

  useEffect(() => {
    if (!token) return;
    (async () => {
      try {
        const [wRes, oRes] = await Promise.all([
          api.request(`/websites?page=1&limit=100`, {}, token),
          api.request(`/operators?page=1&limit=100`, {}, token)
        ]);
        setWebsiteOptions(Array.isArray(wRes.data) ? wRes.data : []);
        setOperatorOptions(Array.isArray(oRes.data) ? oRes.data : []);
      } catch {
        setWebsiteOptions([]);
        setOperatorOptions([]);
      }
    })();
  }, [token]);

  const openCreateModal = () => {
    setCreateForm(emptyCreate);
    setCreateError("");
    setCreateOpen(true);
  };

  const closeCreateModal = () => {
    setCreateOpen(false);
    setCreateError("");
  };

  const submitCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setCreateError("");
    try {
      await api.request(
        "/users",
        {
          method: "POST",
          body: JSON.stringify({
            firstName: createForm.firstName.trim(),
            lastName: createForm.lastName.trim(),
            email: createForm.email.trim(),
            phone: createForm.phone,
            password: createForm.password,
            role: createForm.role,
            status: createForm.status,
            airport: createForm.airport,
            operatorId: createForm.operatorId
          })
        },
        token
      );
      setCreateForm(emptyCreate);
      closeCreateModal();
      await load();
    } catch (err) {
      setCreateError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const submitEdit = async (e) => {
    e.preventDefault();
    if (!editUser?._id) return;
    setSaving(true);
    setEditError("");
    try {
      await api.request(
        `/users/${editUser._id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            firstName: editForm.firstName.trim(),
            lastName: editForm.lastName.trim(),
            email: editForm.email.trim(),
            phone: editForm.phone ?? "",
            role: editForm.role,
            status: editForm.status,
            airport: editForm.airport,
            operatorId: editForm.operatorId
          })
        },
        token
      );
      setEditUser(null);
      setEditError("");
      await load();
    } catch (err) {
      setEditError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const submitReset = async (e) => {
    e.preventDefault();
    if (!resetUserId) return;
    setSaving(true);
    setError("");
    try {
      await api.request(
        `/users/${resetUserId}/reset-password`,
        {
          method: "POST",
          body: JSON.stringify({ password: resetPassword })
        },
        token
      );
      setResetUserId(null);
      setResetPassword("");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteUserId) return;
    setSaving(true);
    setError("");
    try {
      await api.request(`/users/${deleteUserId}`, { method: "DELETE" }, token);
      setDeleteUserId(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (u) => {
    setEditUser(u);
    setEditError("");
    setEditForm({
      firstName: u.firstName || "",
      lastName: u.lastName || "",
      email: u.email || "",
      phone: u.phone || "",
      role: u.role,
      status: u.status,
      airport: u.airport && String(u.airport).trim() !== "" ? u.airport : "*",
      operatorId:
        u.operatorId && String(u.operatorId).trim() !== "" && u.operatorId !== "*"
          ? String(u.operatorId)
          : "*"
    });
  };

  const closeEditModal = () => {
    setEditUser(null);
    setEditError("");
  };

  const currentUserId = String(currentUser?.id ?? currentUser?._id ?? "");

  return (
    <div className="space-y-6">
      <section className="card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Users</h2>
            <p className="text-sm text-slate-600">
              Staff sign-ins for this admin. Set role, status, and which airport or operator they can work with.
            </p>
          </div>
          <button type="button" className="btn-primary" onClick={openCreateModal}>
            Add user
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <label className="block min-w-[200px] flex-1">
            <span className="mb-1 block text-sm text-slate-700">Search</span>
            <input
              className="input"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Name, email, phone"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  setSearch(searchInput);
                  setPage(1);
                }
              }}
            />
          </label>
          <div className="flex items-end gap-2">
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

        {loading ? <Spinner label="Loading users..." /> : null}
        {error ? (
          <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
            {error}
          </p>
        ) : null}

        {!loading && !users.length ? (
          <EmptyState title="No users" subtitle="No accounts match this search." />
        ) : null}

        {!loading && users.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Phone</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Airport</th>
                  <th className="px-3 py-2">Operator</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u._id} className="border-t border-slate-100">
                    <td className="px-3 py-2">
                      {u.firstName} {u.lastName}
                    </td>
                    <td className="px-3 py-2">{u.email}</td>
                    <td className="px-3 py-2">{u.phone || "—"}</td>
                    <td className="px-3 py-2">{roleLabel(u.role)}</td>
                    <td className="max-w-[160px] truncate px-3 py-2 text-xs" title={airportLabel(u.airport)}>
                      {airportLabel(u.airport)}
                    </td>
                    <td className="max-w-[140px] truncate px-3 py-2 text-xs" title={operatorLabel(u.operatorId)}>
                      {operatorLabel(u.operatorId)}
                    </td>
                    <td className="px-3 py-2 capitalize">{u.status}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <TableRowActionsMenu
                        align="right"
                        items={[
                          { label: "Edit", onClick: () => openEdit(u) },
                          {
                            label: "Reset password",
                            onClick: () => {
                              setResetUserId(u._id);
                              setResetPassword("");
                            }
                          },
                          { type: "divider" },
                          {
                            label: "Delete",
                            danger: true,
                            disabled: String(u._id) === currentUserId,
                            onClick: () => setDeleteUserId(u._id)
                          }
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-2 flex flex-wrap items-center justify-end gap-3">
              <p className="text-xs text-slate-500">
                Showing {users.length} of {total} (page {page})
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

      {createOpen ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card max-h-[90vh] w-full max-w-3xl overflow-y-auto">
            <h3 className="text-lg font-semibold text-slate-900">Add user</h3>
            <p className="mt-1 text-sm text-slate-600">
              Enter their details, password, status, role, and optional airport or operator access.
            </p>

            <form className="mt-4" onSubmit={submitCreate}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className={modalFieldClass}>
                  <span className="mb-1 block text-sm text-slate-700">First name</span>
                  <input
                    className="input"
                    required
                    minLength={2}
                    value={createForm.firstName}
                    onChange={(e) => setCreateForm((f) => ({ ...f, firstName: e.target.value }))}
                  />
                </label>
                <label className={modalFieldClass}>
                  <span className="mb-1 block text-sm text-slate-700">Last name</span>
                  <input
                    className="input"
                    value={createForm.lastName}
                    onChange={(e) => setCreateForm((f) => ({ ...f, lastName: e.target.value }))}
                    placeholder="Optional"
                  />
                </label>
                <label className={modalFieldClass}>
                  <span className="mb-1 block text-sm text-slate-700">Email</span>
                  <input
                    className="input"
                    type="email"
                    required
                    autoComplete="off"
                    value={createForm.email}
                    onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
                  />
                </label>
                <label className={modalFieldClass}>
                  <span className="mb-1 block text-sm text-slate-700">Phone</span>
                  <input
                    className="input"
                    value={createForm.phone}
                    onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))}
                  />
                </label>
                <label className={modalFieldClass}>
                  <span className="mb-1 block text-sm text-slate-700">Password</span>
                  <PasswordInput
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={createForm.password}
                    onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
                  />
                </label>
                <label className={modalFieldClass}>
                  <span className="mb-1 block text-sm text-slate-700">Status</span>
                  <select
                    className="input"
                    value={createForm.status}
                    onChange={(e) => setCreateForm((f) => ({ ...f, status: e.target.value }))}
                  >
                    {statuses.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={modalFieldClass}>
                  <span className="mb-1 block text-sm text-slate-700">Role</span>
                  <select
                    className="input"
                    value={createForm.role}
                    onChange={(e) => setCreateForm((f) => ({ ...f, role: e.target.value }))}
                  >
                    {USER_ROLE_OPTIONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  {scopeHint(createForm)}
                </label>
                <label className={modalFieldClass}>
                  <span className="mb-1 block text-sm text-slate-700">Airport</span>
                  <select
                    className="input"
                    value={createForm.airport}
                    onChange={(e) => setCreateForm((f) => ({ ...f, airport: e.target.value }))}
                  >
                    <option value="*">ALL</option>
                    {sortedWebsites.map((w) => (
                      <option key={w.id ?? w.shortCode} value={w.shortCode || ""}>
                        {(w.airportName || w.webName || w.shortCode) + (w.shortCode ? ` (${w.shortCode})` : "")}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={modalFieldClass}>
                  <span className="mb-1 block text-sm text-slate-700">Operator</span>
                  <select
                    className="input"
                    value={createForm.operatorId}
                    onChange={(e) => setCreateForm((f) => ({ ...f, operatorId: e.target.value }))}
                  >
                    <option value="*">ALL</option>
                    {sortedOperators.map((o) => (
                      <option key={o._id} value={String(o._id)}>
                        {o.description || `Operator ${o._id}`}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {createError ? (
                <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
                  {createError}
                </p>
              ) : null}

              <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" className="btn-secondary" onClick={closeCreateModal}>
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

      {editUser ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card max-h-[90vh] w-full max-w-3xl overflow-y-auto">
            <h3 className="text-lg font-semibold text-slate-900">Edit user</h3>
            <p className="mt-1 text-sm text-slate-600">Update their profile, role, and airport or operator access.</p>

            <form className="mt-4" onSubmit={submitEdit}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className={modalFieldClass}>
                  <span className="mb-1 block text-sm text-slate-700">First name</span>
                  <input
                    className="input"
                    required
                    minLength={2}
                    value={editForm.firstName}
                    onChange={(e) => setEditForm((f) => ({ ...f, firstName: e.target.value }))}
                  />
                </label>
                <label className={modalFieldClass}>
                  <span className="mb-1 block text-sm text-slate-700">Last name</span>
                  <input
                    className="input"
                    value={editForm.lastName}
                    onChange={(e) => setEditForm((f) => ({ ...f, lastName: e.target.value }))}
                    placeholder="Optional"
                  />
                </label>
                <label className={modalFieldClass}>
                  <span className="mb-1 block text-sm text-slate-700">Email</span>
                  <input
                    className="input"
                    type="email"
                    required
                    value={editForm.email}
                    onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                  />
                </label>
                <label className={modalFieldClass}>
                  <span className="mb-1 block text-sm text-slate-700">Phone</span>
                  <input
                    className="input"
                    value={editForm.phone}
                    onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                  />
                </label>
                <label className={modalFieldClass}>
                  <span className="mb-1 block text-sm text-slate-700">Role</span>
                  <select
                    className="input"
                    value={editForm.role}
                    onChange={(e) => setEditForm((f) => ({ ...f, role: e.target.value }))}
                  >
                    {editRoleOptions.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  {scopeHint(editForm)}
                </label>
                <label className={modalFieldClass}>
                  <span className="mb-1 block text-sm text-slate-700">Status</span>
                  <select
                    className="input"
                    value={editForm.status}
                    onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))}
                  >
                    {statuses.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={modalFieldClass}>
                  <span className="mb-1 block text-sm text-slate-700">Airport</span>
                  <select
                    className="input"
                    value={editForm.airport}
                    onChange={(e) => setEditForm((f) => ({ ...f, airport: e.target.value }))}
                  >
                    <option value="*">ALL</option>
                    {sortedWebsites.map((w) => (
                      <option key={w.id ?? w.shortCode} value={w.shortCode || ""}>
                        {(w.airportName || w.webName || w.shortCode) + (w.shortCode ? ` (${w.shortCode})` : "")}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={modalFieldClass}>
                  <span className="mb-1 block text-sm text-slate-700">Operator</span>
                  <select
                    className="input"
                    value={editForm.operatorId}
                    onChange={(e) => setEditForm((f) => ({ ...f, operatorId: e.target.value }))}
                  >
                    <option value="*">ALL</option>
                    {sortedOperators.map((o) => (
                      <option key={o._id} value={String(o._id)}>
                        {o.description || `Operator ${o._id}`}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {editError ? (
                <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
                  {editError}
                </p>
              ) : null}

              <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" className="btn-secondary" onClick={closeEditModal}>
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

      {resetUserId ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <form className="card w-full max-w-md" onSubmit={submitReset}>
            <h3 className="text-lg font-semibold">Set new password</h3>
            <p className="mt-1 text-sm text-slate-600">The user will use this password on next login.</p>
            <label className="mt-4 block">
              <span className="mb-1 block text-sm text-slate-700">New password</span>
              <PasswordInput
                required
                minLength={8}
                autoComplete="new-password"
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setResetUserId(null)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                Update password
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {deleteUserId ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card w-full max-w-md">
            <h3 className="text-lg font-semibold">Delete user?</h3>
            <p className="mt-2 text-sm text-slate-600">This cannot be undone.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setDeleteUserId(null)}>
                Cancel
              </button>
              <button type="button" className="btn-primary bg-rose-600 hover:bg-rose-700" onClick={confirmDelete}>
                Delete
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
