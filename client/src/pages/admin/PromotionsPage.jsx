import { addMonths, format } from "date-fns";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DateField } from "../../components/DateField.jsx";
import { EmptyState } from "../../components/EmptyState.jsx";
import { Spinner } from "../../components/Spinner.jsx";
import { TableRowActionsMenu } from "../../components/TableRowActionsMenu.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";

const toDateInput = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
};

/** Resolve agent dropdown value from stored id/name against the agents list. */
function promoAgentSelectValue(agentId, agentName, agentsList) {
  const idStr =
    agentId != null && agentId !== "" && String(agentId) !== "0" ? String(agentId) : "";
  if (idStr && agentsList.some((a) => a._id === idStr)) return idStr;
  if (agentName && agentsList.length) {
    const byName = agentsList.find((a) => a.agent === agentName);
    if (byName) return byName._id;
  }
  return "";
}

const PAGE_SIZE = 10;

/** Legacy PHP matches promos where `website` equals the channel code or the literal `All`. */
const PROMO_WEBSITE_ALL = "All";

function websiteNotInLoadedList(stored, websites) {
  const s = String(stored ?? "").trim();
  if (!s || s === PROMO_WEBSITE_ALL) return false;
  return !websites.some((w) => String(w.shortCode || "") === s);
}

function createEmptyPromotionForm() {
  const today = new Date();
  return {
    code: "",
    promotionalName: "",
    amount: "10",
    discountType: "percent",
    validFrom: format(today, "yyyy-MM-dd"),
    validTo: format(addMonths(today, 3), "yyyy-MM-dd"),
    agent: "",
    agentId: "",
    website: ""
  };
}

export const PromotionsPage = () => {
  const { token, user } = useAuth();
  const canWrite = user?.permissions?.includes("promotions:write");
  const canReadAgents = user?.permissions?.includes("agents:read");
  const canWriteAgents = user?.permissions?.includes("agents:write");

  const [agents, setAgents] = useState([]);
  const [quickAgentCreate, setQuickAgentCreate] = useState("");
  const [quickAgentEdit, setQuickAgentEdit] = useState("");

  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [validActiveOnly, setValidActiveOnly] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(() => createEmptyPromotionForm());
  const [createError, setCreateError] = useState("");
  const [websiteOptions, setWebsiteOptions] = useState([]);

  const [editRow, setEditRow] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [editError, setEditError] = useState("");

  const [deleteId, setDeleteId] = useState(null);

  const sortedWebsites = useMemo(
    () =>
      [...websiteOptions].sort((a, b) =>
        String(a.shortCode || "").localeCompare(String(b.shortCode || ""), undefined, { sensitivity: "base" })
      ),
    [websiteOptions]
  );

  const todayMin = format(new Date(), "yyyy-MM-dd");
  const validToMin = createForm.validFrom && createForm.validFrom >= todayMin ? createForm.validFrom : todayMin;

  const loadAgents = useCallback(async () => {
    if (!token || !canReadAgents) {
      setAgents([]);
      return;
    }
    try {
      const res = await api.request("/agents?limit=100", {}, token);
      setAgents(Array.isArray(res.data) ? res.data : []);
    } catch {
      setAgents([]);
    }
  }, [token, canReadAgents]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE)
      });
      if (validActiveOnly) params.set("validActive", "true");
      const res = await api.request(`/promotions?${params}`, {}, token);
      setRows(Array.isArray(res.data) ? res.data : []);
      setTotal(Number(res.total ?? 0));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, validActiveOnly, page]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  useEffect(() => {
    if (!token || !canWrite) return;
    (async () => {
      try {
        const res = await api.request(`/websites?page=1&limit=100`, {}, token);
        setWebsiteOptions(Array.isArray(res.data) ? res.data : []);
      } catch {
        setWebsiteOptions([]);
      }
    })();
  }, [token, canWrite]);

  const addAgentInline = async (mode) => {
    const raw = mode === "create" ? quickAgentCreate : quickAgentEdit;
    const name = raw.trim();
    if (!name || !canWriteAgents) return;
    setSaving(true);
    setError("");
    try {
      const res = await api.request("/agents", { method: "POST", body: JSON.stringify({ agent: name }) }, token);
      await loadAgents();
      const newId = res.data?._id;
      const agentLabel = res.data?.agent || name;
      if (newId) {
        if (mode === "create") {
          setCreateForm((f) => ({ ...f, agent: agentLabel, agentId: newId }));
          setQuickAgentCreate("");
        } else {
          setEditForm((f) => ({ ...f, agent: agentLabel, agentId: newId }));
          setQuickAgentEdit("");
        }
      }
    } catch (err) {
      const msg = err.message;
      setError(msg);
      if (mode === "create") setCreateError(msg);
      if (mode === "edit") setEditError(msg);
    } finally {
      setSaving(false);
    }
  };

  const submitCreate = async (e) => {
    e.preventDefault();
    setCreateError("");

    const code = createForm.code.trim();
    if (code.length < 2) {
      setCreateError("Code must be at least 2 characters.");
      return;
    }

    const nameVal = createForm.promotionalName.trim();
    if (!nameVal) {
      setCreateError("Enter a promotion name.");
      return;
    }

    if (createForm.discountType !== "percent" && createForm.discountType !== "fixed") {
      setCreateError("Choose a discount type (percent or fixed).");
      return;
    }

    const amtRaw = createForm.amount;
    const amt = Number(amtRaw);
    if (amtRaw === "" || Number.isNaN(amt) || amt < 0) {
      setCreateError("Enter a valid amount (0 or greater).");
      return;
    }
    if (createForm.discountType === "percent" && amt > 100) {
      setCreateError("Percent discount cannot be greater than 100.");
      return;
    }

    const vf = String(createForm.validFrom || "").trim();
    const vt = String(createForm.validTo || "").trim();
    if (!vf) {
      setCreateError("Choose a valid from date.");
      return;
    }
    if (!vt) {
      setCreateError("Choose a valid to date.");
      return;
    }
    if (vf < todayMin) {
      setCreateError("Valid from cannot be before today.");
      return;
    }
    if (vt < vf) {
      setCreateError("Valid to must be on or after valid from.");
      return;
    }

    const websiteVal = createForm.website.trim();
    if (!websiteVal) {
      setCreateError("Select a website.");
      return;
    }

    if (canReadAgents) {
      if (!createForm.agentId || !createForm.agent.trim()) {
        setCreateError("Select an agent name.");
        return;
      }
    } else if (!createForm.agent.trim()) {
      setCreateError("Enter an agent name.");
      return;
    }

    setSaving(true);
    try {
      await api.request(
        "/promotions",
        {
          method: "POST",
          body: JSON.stringify({
            code,
            promotionalName: nameVal,
            amount: amt,
            discountType: createForm.discountType,
            validFrom: vf,
            validTo: vt,
            agent: createForm.agent.trim(),
            agentId: createForm.agentId.trim(),
            website: websiteVal
          })
        },
        token
      );
      setCreateForm(createEmptyPromotionForm());
      setCreateError("");
      setCreateOpen(false);
      await load();
    } catch (err) {
      setCreateError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const submitEdit = async (e) => {
    e.preventDefault();
    if (!editRow?._id) return;
    setEditError("");

    const code = editForm.code.trim();
    if (code.length < 2) {
      setEditError("Code must be at least 2 characters.");
      return;
    }

    const nameVal = editForm.promotionalName.trim();
    if (!nameVal) {
      setEditError("Enter a promotion name.");
      return;
    }

    if (editForm.discountType !== "percent" && editForm.discountType !== "fixed") {
      setEditError("Choose a discount type (percent or fixed).");
      return;
    }

    const amtRaw = editForm.amount;
    const amt = Number(amtRaw);
    if (amtRaw === "" || Number.isNaN(amt) || amt < 0) {
      setEditError("Enter a valid amount (0 or greater).");
      return;
    }
    if (editForm.discountType === "percent" && amt > 100) {
      setEditError("Percent discount cannot be greater than 100.");
      return;
    }

    const vf = String(editForm.validFrom || "").trim();
    const vt = String(editForm.validTo || "").trim();
    if (!vf) {
      setEditError("Choose a valid from date.");
      return;
    }
    if (!vt) {
      setEditError("Choose a valid to date.");
      return;
    }
    if (vt < vf) {
      setEditError("Valid to must be on or after valid from.");
      return;
    }

    setSaving(true);
    try {
      const body = {
        ...editForm,
        code,
        promotionalName: nameVal,
        amount: amt,
        validFrom: vf,
        validTo: vt,
        website: String(editForm.website ?? "").trim()
      };
      await api.request(`/promotions/${editRow._id}`, { method: "PATCH", body: JSON.stringify(body) }, token);
      setEditRow(null);
      setEditError("");
      await load();
    } catch (err) {
      setEditError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    setSaving(true);
    setError("");
    try {
      await api.request(`/promotions/${deleteId}`, { method: "DELETE" }, token);
      setDeleteId(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (r) => {
    setQuickAgentEdit("");
    setEditError("");
    setEditRow(r);
    setEditForm({
      code: r.code,
      promotionalName: r.promotionalName,
      amount: String(r.amount),
      discountType: r.discountType || "percent",
      validFrom: toDateInput(r.validFrom),
      validTo: toDateInput(r.validTo),
      agent: r.agent || "",
      agentId: r.agentId != null && String(r.agentId) !== "0" ? String(r.agentId) : "",
      website: r.website || ""
    });
  };

  return (
    <div className="space-y-6">
      <section className="card">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-slate-900">Promotions</h2>
            <p className="text-sm text-slate-600">
              Create and manage discount codes. You can link a code to an agent from <strong>Agents</strong> in the
              sidebar. The bookings count shows how many bookings used each code.
            </p>
          </div>
          {canWrite ? (
            <div className="flex w-full shrink-0 justify-end sm:w-auto">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setCreateForm(createEmptyPromotionForm());
                  setCreateError("");
                  setQuickAgentCreate("");
                  setCreateOpen(true);
                }}
              >
                Add promotion
              </button>
            </div>
          ) : null}
        </div>

        <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={validActiveOnly}
            onChange={(e) => {
              setValidActiveOnly(e.target.checked);
              setPage(1);
            }}
          />
          Show only currently valid (by dates)
        </label>

        {loading ? <Spinner label="Loading promotions..." /> : null}
        {error ? (
          <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
            {error}
          </p>
        ) : null}

        {!loading && !rows.length ? (
          <EmptyState title="No promotions" subtitle="Create a code with validity dates and percent or fixed discount." />
        ) : null}

        {!loading && rows.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Agent</th>
                  <th className="px-3 py-2">Discount</th>
                  <th className="px-3 py-2">Valid</th>
                  <th className="px-3 py-2">Bookings</th>
                  {canWrite ? <th className="px-3 py-2 text-right">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r._id} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-mono text-xs font-semibold text-slate-900">{r.code}</td>
                    <td className="px-3 py-2 text-slate-800">{r.promotionalName}</td>
                    <td className="px-3 py-2 text-slate-700">{r.agent || "—"}</td>
                    <td className="px-3 py-2">
                      {r.discountType === "fixed" ? `£${Number(r.amount).toFixed(2)} off` : `${r.amount}%`}
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-600">
                      {toDateInput(r.validFrom)} → {toDateInput(r.validTo)}
                    </td>
                    <td className="px-3 py-2">{r.bookingUsageCount ?? 0}</td>
                    {canWrite ? (
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <TableRowActionsMenu
                          align="right"
                          items={[
                            { label: "Edit", onClick: () => openEdit(r) },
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
          <div className="card max-h-[92vh] w-full max-w-3xl overflow-y-auto">
            <h3 className="text-lg font-semibold">Add promotion</h3>
            {createError ? (
              <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
                {createError}
              </p>
            ) : null}
            <form className="mt-4 space-y-3" onSubmit={submitCreate} noValidate>
              <div className="grid gap-3 md:grid-cols-2">
                <label className="block min-w-0">
                  <span className="mb-1 block text-sm text-slate-700">Code</span>
                  <input
                    className="input font-mono"
                    maxLength={48}
                    value={createForm.code}
                    onChange={(e) => setCreateForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                    placeholder="e.g. SUMMER10"
                  />
                </label>
                <label className="block min-w-0">
                  <span className="mb-1 block text-sm text-slate-700">Promotion name</span>
                  <input
                    className="input"
                    value={createForm.promotionalName}
                    onChange={(e) => setCreateForm((f) => ({ ...f, promotionalName: e.target.value }))}
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-sm text-slate-700">Type</span>
                  <select
                    className="input"
                    value={createForm.discountType}
                    onChange={(e) => setCreateForm((f) => ({ ...f, discountType: e.target.value }))}
                  >
                    <option value="percent">Percent</option>
                    <option value="fixed">Fixed (£ off)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm text-slate-700">Amount</span>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    step={createForm.discountType === "percent" ? 1 : 0.01}
                    value={createForm.amount}
                    onChange={(e) => setCreateForm((f) => ({ ...f, amount: e.target.value }))}
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-sm text-slate-700">Valid from</span>
                  <DateField
                    min={todayMin}
                    value={createForm.validFrom}
                    onChange={(v) =>
                      setCreateForm((f) => {
                        const next = { ...f, validFrom: v };
                        if (v && f.validTo && f.validTo < v) next.validTo = v;
                        return next;
                      })
                    }
                    placeholder="Valid from"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm text-slate-700">Valid to</span>
                  <DateField
                    min={validToMin}
                    value={createForm.validTo}
                    onChange={(v) => setCreateForm((f) => ({ ...f, validTo: v }))}
                    placeholder="Valid to"
                  />
                </label>
              </div>
              {canReadAgents ? (
                <>
                  <div className="grid gap-3 md:grid-cols-2 md:items-start">
                    <div className="min-w-0">
                      {sortedWebsites.length ? (
                        <label className="block">
                          <span className="mb-1 block text-sm text-slate-700">Select website</span>
                          <select
                            className="input"
                            value={createForm.website}
                            onChange={(e) => setCreateForm((f) => ({ ...f, website: e.target.value }))}
                          >
                            <option value="">Choose a website</option>
                            <option value={PROMO_WEBSITE_ALL}>All websites</option>
                            {sortedWebsites.map((w) => (
                              <option key={w.id ?? w.shortCode} value={w.shortCode || ""}>
                                {(w.airportName || w.webName || w.shortCode) + (w.shortCode ? ` (${w.shortCode})` : "")}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        <label className="block">
                          <span className="mb-1 block text-sm text-slate-700">Select website</span>
                          <input
                            className="input"
                            value={createForm.website}
                            onChange={(e) => setCreateForm((f) => ({ ...f, website: e.target.value }))}
                            placeholder="Website code, or All for every site"
                          />
                          <p className="mt-1 text-xs text-slate-500">
                            No websites loaded from your account; enter the code or name manually.
                          </p>
                        </label>
                      )}
                    </div>
                    <label className="block min-w-0">
                      <span className="mb-1 block text-sm text-slate-700">Agent name</span>
                      <select
                        className="input"
                        value={promoAgentSelectValue(createForm.agentId, createForm.agent, agents)}
                        onChange={(e) => {
                          const sid = e.target.value;
                          const sel = agents.find((a) => a._id === sid);
                          setCreateForm((f) => ({
                            ...f,
                            agent: sel ? sel.agent : "",
                            agentId: sel ? sel._id : ""
                          }));
                        }}
                      >
                        <option value="">Select agent name</option>
                        {agents.map((a) => (
                          <option key={a._id} value={a._id}>
                            {a.agent}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {canWriteAgents ? (
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="block min-w-[160px] flex-1">
                        <span className="mb-1 block text-xs text-slate-600">New agent (optional)</span>
                        <input
                          className="input"
                          value={quickAgentCreate}
                          onChange={(e) => setQuickAgentCreate(e.target.value)}
                          placeholder="New agent name, then Add & use"
                        />
                      </label>
                      <button
                        type="button"
                        className="btn-secondary mb-0.5 text-sm"
                        disabled={saving || !quickAgentCreate.trim()}
                        onClick={() => addAgentInline("create")}
                      >
                        Add &amp; use
                      </button>
                    </div>
                  ) : null}
                </>
              ) : (
                <>
                  {sortedWebsites.length ? (
                    <label className="block">
                      <span className="mb-1 block text-sm text-slate-700">Select website</span>
                      <select
                        className="input"
                        value={createForm.website}
                        onChange={(e) => setCreateForm((f) => ({ ...f, website: e.target.value }))}
                      >
                        <option value="">Choose a website</option>
                        <option value={PROMO_WEBSITE_ALL}>All websites</option>
                        {sortedWebsites.map((w) => (
                          <option key={w.id ?? w.shortCode} value={w.shortCode || ""}>
                            {(w.airportName || w.webName || w.shortCode) + (w.shortCode ? ` (${w.shortCode})` : "")}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label className="block">
                      <span className="mb-1 block text-sm text-slate-700">Select website</span>
                      <input
                        className="input"
                        value={createForm.website}
                        onChange={(e) => setCreateForm((f) => ({ ...f, website: e.target.value }))}
                        placeholder="Website code, or All for every site"
                      />
                      <p className="mt-1 text-xs text-slate-500">
                        No websites loaded from your account; enter the code or name manually.
                      </p>
                    </label>
                  )}
                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="block min-w-0 md:col-span-2">
                      <span className="mb-1 block text-sm text-slate-700">Agent name</span>
                      <input
                        className="input"
                        value={createForm.agent}
                        onChange={(e) => setCreateForm((f) => ({ ...f, agent: e.target.value }))}
                      />
                    </label>
                    <label className="block min-w-0 md:col-span-2">
                      <span className="mb-1 block text-sm text-slate-700">Agent ID (optional)</span>
                      <input
                        className="input"
                        value={createForm.agentId}
                        onChange={(e) => setCreateForm((f) => ({ ...f, agentId: e.target.value }))}
                        placeholder="If your integration uses a numeric id"
                      />
                    </label>
                  </div>
                </>
              )}
              <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-end sm:justify-end">
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setCreateOpen(false);
                      setCreateError("");
                      setCreateForm(createEmptyPromotionForm());
                    }}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary" disabled={saving}>
                    {saving ? "Saving…" : "Create"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {editRow && canWrite ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card max-h-[92vh] w-full max-w-3xl overflow-y-auto">
            <h3 className="text-lg font-semibold">Edit promotion</h3>
            {editError ? (
              <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
                {editError}
              </p>
            ) : null}
            <form className="mt-4 space-y-3" onSubmit={submitEdit} noValidate>
              <div className="grid gap-3 md:grid-cols-2">
                <label className="block min-w-0">
                  <span className="mb-1 block text-sm text-slate-700">Code</span>
                  <input
                    className="input font-mono"
                    value={editForm.code}
                    onChange={(e) => setEditForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                  />
                </label>
                <label className="block min-w-0">
                  <span className="mb-1 block text-sm text-slate-700">Promotion name</span>
                  <input
                    className="input"
                    value={editForm.promotionalName}
                    onChange={(e) => setEditForm((f) => ({ ...f, promotionalName: e.target.value }))}
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-sm text-slate-700">Type</span>
                  <select
                    className="input"
                    value={editForm.discountType}
                    onChange={(e) => setEditForm((f) => ({ ...f, discountType: e.target.value }))}
                  >
                    <option value="percent">Percent</option>
                    <option value="fixed">Fixed (£ off)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm text-slate-700">Amount</span>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    step={editForm.discountType === "percent" ? 1 : 0.01}
                    value={editForm.amount}
                    onChange={(e) => setEditForm((f) => ({ ...f, amount: e.target.value }))}
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-sm text-slate-700">Valid from</span>
                  <DateField
                    value={editForm.validFrom}
                    onChange={(v) => setEditForm((f) => ({ ...f, validFrom: v }))}
                    placeholder="Valid from"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm text-slate-700">Valid to</span>
                  <DateField
                    value={editForm.validTo}
                    onChange={(v) => setEditForm((f) => ({ ...f, validTo: v }))}
                    placeholder="Valid to"
                  />
                </label>
              </div>
              {canReadAgents ? (
                <>
                  <div className="grid gap-3 md:grid-cols-2 md:items-start">
                    <div className="min-w-0">
                      {sortedWebsites.length ? (
                        <label className="block">
                          <span className="mb-1 block text-sm text-slate-700">Select website</span>
                          <select
                            className="input"
                            value={editForm.website}
                            onChange={(e) => setEditForm((f) => ({ ...f, website: e.target.value }))}
                          >
                            <option value="">Choose a website</option>
                            <option value={PROMO_WEBSITE_ALL}>All websites</option>
                            {websiteNotInLoadedList(editForm.website, sortedWebsites) ? (
                              <option value={editForm.website}>{editForm.website} (current)</option>
                            ) : null}
                            {sortedWebsites.map((w) => (
                              <option key={w.id ?? w.shortCode} value={w.shortCode || ""}>
                                {(w.airportName || w.webName || w.shortCode) + (w.shortCode ? ` (${w.shortCode})` : "")}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        <label className="block">
                          <span className="mb-1 block text-sm text-slate-700">Select website</span>
                          <input
                            className="input"
                            value={editForm.website}
                            onChange={(e) => setEditForm((f) => ({ ...f, website: e.target.value }))}
                            placeholder="Website or channel code"
                          />
                          <p className="mt-1 text-xs text-slate-500">No websites loaded; enter code manually.</p>
                        </label>
                      )}
                    </div>
                    <label className="block min-w-0">
                      <span className="mb-1 block text-sm text-slate-700">Agent name</span>
                      <select
                        className="input"
                        value={promoAgentSelectValue(editForm.agentId, editForm.agent, agents)}
                        onChange={(e) => {
                          const sid = e.target.value;
                          const sel = agents.find((a) => a._id === sid);
                          setEditForm((f) => ({
                            ...f,
                            agent: sel ? sel.agent : "",
                            agentId: sel ? sel._id : ""
                          }));
                        }}
                      >
                        <option value="">— None —</option>
                        {agents.map((a) => (
                          <option key={a._id} value={a._id}>
                            {a.agent}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {canWriteAgents ? (
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="block min-w-[160px] flex-1">
                        <span className="mb-1 block text-xs text-slate-600">New agent (optional)</span>
                        <input
                          className="input"
                          value={quickAgentEdit}
                          onChange={(e) => setQuickAgentEdit(e.target.value)}
                          placeholder="New agent name, then Add & use"
                        />
                      </label>
                      <button
                        type="button"
                        className="btn-secondary mb-0.5 text-sm"
                        disabled={saving || !quickAgentEdit.trim()}
                        onClick={() => addAgentInline("edit")}
                      >
                        Add &amp; use
                      </button>
                    </div>
                  ) : null}
                </>
              ) : (
                <>
                  {sortedWebsites.length ? (
                    <label className="block">
                      <span className="mb-1 block text-sm text-slate-700">Select website</span>
                      <select
                        className="input"
                        value={editForm.website}
                        onChange={(e) => setEditForm((f) => ({ ...f, website: e.target.value }))}
                      >
                        <option value="">Choose a website</option>
                        <option value={PROMO_WEBSITE_ALL}>All websites</option>
                        {websiteNotInLoadedList(editForm.website, sortedWebsites) ? (
                          <option value={editForm.website}>{editForm.website} (current)</option>
                        ) : null}
                        {sortedWebsites.map((w) => (
                          <option key={w.id ?? w.shortCode} value={w.shortCode || ""}>
                            {(w.airportName || w.webName || w.shortCode) + (w.shortCode ? ` (${w.shortCode})` : "")}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label className="block">
                      <span className="mb-1 block text-sm text-slate-700">Select website</span>
                      <input
                        className="input"
                        value={editForm.website}
                        onChange={(e) => setEditForm((f) => ({ ...f, website: e.target.value }))}
                        placeholder="Website code, or All for every site"
                      />
                    </label>
                  )}
                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="block min-w-0">
                      <span className="mb-1 block text-sm text-slate-700">Agent</span>
                      <input
                        className="input"
                        value={editForm.agent}
                        onChange={(e) => setEditForm((f) => ({ ...f, agent: e.target.value }))}
                      />
                    </label>
                    <label className="block min-w-0">
                      <span className="mb-1 block text-sm text-slate-700">Agent ID</span>
                      <input
                        className="input"
                        value={editForm.agentId}
                        onChange={(e) => setEditForm((f) => ({ ...f, agentId: e.target.value }))}
                      />
                    </label>
                  </div>
                </>
              )}
              <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-end sm:justify-end">
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setEditRow(null);
                      setEditError("");
                    }}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary" disabled={saving}>
                    {saving ? "Saving…" : "Save"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {deleteId && canWrite ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card w-full max-w-md">
            <h3 className="text-lg font-semibold">Delete promotion?</h3>
            <p className="mt-2 text-sm text-slate-600">Past bookings keep their stored promo code; this only removes the rule for future use.</p>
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
