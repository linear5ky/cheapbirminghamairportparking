import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";
import { DateField } from "../../components/DateField.jsx";
import { Spinner } from "../../components/Spinner.jsx";
import { TableRowActionsMenu } from "../../components/TableRowActionsMenu.jsx";

const downloadInvoiceFile = async (token, id, format, onError) => {
  const ext = format === "csv" ? "csv" : "pdf";
  try {
    const blob = await api.downloadBlob(`/invoices/${id}/${ext}`, token);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `invoice-${id}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    onError(err.message);
  }
};

const BOOKING_STATUS_OPTIONS = ["new", "confirmed", "cancelled", "no_show", "refunded", "completed"];

const initialInvoiceForm = {
  invoiceType: "admin",
  airport: "",
  operatorName: "",
  fromDate: "",
  toDate: "",
  notes: "",
  statuses: []
};

const initialAccountForm = {
  airport: "",
  fromDate: "",
  toDate: "",
  googleCost: 0,
  googleCostRefund: 0,
  disputeAmount: 0,
  officeCost: 0,
  screenshotUrl: ""
};

export const InvoicesPage = () => {
  const { token } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [invoices, setInvoices] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [invoiceForm, setInvoiceForm] = useState(initialInvoiceForm);
  const [accountForm, setAccountForm] = useState(initialAccountForm);
  const [listFilters, setListFilters] = useState({
    invoiceType: "",
    airport: "",
    fromDate: "",
    toDate: ""
  });
  const [operatorChoices, setOperatorChoices] = useState([]);

  const buildInvoiceListQuery = () => {
    const params = new URLSearchParams();
    if (listFilters.invoiceType) params.set("invoiceType", listFilters.invoiceType);
    if (listFilters.airport.trim()) params.set("airport", listFilters.airport.trim());
    if (listFilters.fromDate) params.set("fromDate", `${listFilters.fromDate}T00:00:00.000Z`);
    if (listFilters.toDate) params.set("toDate", `${listFilters.toDate}T23:59:59.999Z`);
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [invoiceRes, accountRes] = await Promise.all([
        api.request(`/invoices${buildInvoiceListQuery()}`, {}, token),
        api.request("/invoices/accounts", {}, token)
      ]);
      setInvoices(invoiceRes.data);
      setAccounts(accountRes.data);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!token) return;
    (async () => {
      try {
        const res = await api.request("/operators?activeOnly=true&limit=100", {}, token);
        setOperatorChoices(res.data || []);
      } catch {
        setOperatorChoices([]);
      }
    })();
  }, [token]);

  const submitInvoice = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.request(
        "/invoices/generate",
        {
          method: "POST",
          body: JSON.stringify({
            ...invoiceForm,
            fromDate: `${invoiceForm.fromDate}T00:00:00.000Z`,
            toDate: `${invoiceForm.toDate}T23:59:59.999Z`,
            ...(invoiceForm.statuses.length ? { statuses: invoiceForm.statuses } : {})
          })
        },
        token
      );
      setInvoiceForm(initialInvoiceForm);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const submitAccount = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.request(
        "/invoices/accounts",
        {
          method: "POST",
          body: JSON.stringify({
            ...accountForm,
            googleCost: Number(accountForm.googleCost),
            googleCostRefund: Number(accountForm.googleCostRefund),
            disputeAmount: Number(accountForm.disputeAmount),
            officeCost: Number(accountForm.officeCost),
            customAdjustments: [],
            fromDate: `${accountForm.fromDate}T00:00:00.000Z`,
            toDate: `${accountForm.toDate}T23:59:59.999Z`
          })
        },
        token
      );
      setAccountForm(initialAccountForm);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
          {error}
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="card">
          <h2 className="text-lg font-semibold">Generate invoice</h2>
          <p className="mb-4 text-sm text-slate-600">Create admin or operator invoices from booking date ranges.</p>
          <form className="space-y-3" onSubmit={submitInvoice}>
            <label className="block">
              <span className="mb-1 block text-sm text-slate-700">Invoice type</span>
              <select
                className="input"
                value={invoiceForm.invoiceType}
                onChange={(e) => setInvoiceForm((prev) => ({ ...prev, invoiceType: e.target.value }))}
              >
                <option value="admin">Admin</option>
                <option value="operator">Operator</option>
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">From date</span>
                <DateField
                  required
                  value={invoiceForm.fromDate}
                  onChange={(v) => setInvoiceForm((prev) => ({ ...prev, fromDate: v }))}
                  placeholder="From"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">To date</span>
                <DateField
                  required
                  value={invoiceForm.toDate}
                  onChange={(v) => setInvoiceForm((prev) => ({ ...prev, toDate: v }))}
                  placeholder="To"
                />
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block text-sm text-slate-700">Airport (optional)</span>
              <input
                className="input"
                value={invoiceForm.airport}
                onChange={(e) => setInvoiceForm((prev) => ({ ...prev, airport: e.target.value }))}
              />
            </label>
            {invoiceForm.invoiceType === "operator" ? (
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">Operator name</span>
                <input
                  className="input"
                  list="invoice-operator-names"
                  value={invoiceForm.operatorName}
                  onChange={(e) => setInvoiceForm((prev) => ({ ...prev, operatorName: e.target.value }))}
                  placeholder="Select or type operator name"
                />
                <datalist id="invoice-operator-names">
                  {operatorChoices.map((op) => (
                    <option key={op._id} value={op.description} />
                  ))}
                </datalist>
                <p className="mt-1 text-xs text-slate-500">
                  Pulled from <span className="font-medium">Operators</span> when available; you can edit freely.
                </p>
              </label>
            ) : null}
            <label className="block">
              <span className="mb-1 block text-sm text-slate-700">Notes</span>
              <textarea
                className="input min-h-20"
                value={invoiceForm.notes}
                onChange={(e) => setInvoiceForm((prev) => ({ ...prev, notes: e.target.value }))}
              />
            </label>
            <fieldset className="rounded-lg border border-slate-200 p-3">
              <legend className="px-1 text-sm text-slate-700">Booking statuses (optional)</legend>
              <p className="mb-2 text-xs text-slate-500">Leave all unchecked to include every status in the date range.</p>
              <div className="flex flex-wrap gap-3">
                {BOOKING_STATUS_OPTIONS.map((st) => (
                  <label key={st} className="flex items-center gap-2 text-sm capitalize">
                    <input
                      type="checkbox"
                      checked={invoiceForm.statuses.includes(st)}
                      onChange={(e) => {
                        setInvoiceForm((prev) => ({
                          ...prev,
                          statuses: e.target.checked
                            ? [...prev.statuses, st]
                            : prev.statuses.filter((s) => s !== st)
                        }));
                      }}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    {st}
                  </label>
                ))}
              </div>
            </fieldset>
            <button className="btn-primary w-full" disabled={saving}>
              {saving ? "Generating..." : "Generate invoice"}
            </button>
          </form>
        </section>

        <section className="card">
          <h2 className="text-lg font-semibold">Apply account costs</h2>
          <p className="mb-4 text-sm text-slate-600">Store Google/dispute/office costs and allocate across period bookings.</p>
          <form className="space-y-3" onSubmit={submitAccount}>
            <label className="block">
              <span className="mb-1 block text-sm text-slate-700">Airport</span>
              <input
                className="input"
                value={accountForm.airport}
                onChange={(e) => setAccountForm((prev) => ({ ...prev, airport: e.target.value }))}
                required
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">From date</span>
                <DateField
                  required
                  value={accountForm.fromDate}
                  onChange={(v) => setAccountForm((prev) => ({ ...prev, fromDate: v }))}
                  placeholder="From"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm text-slate-700">To date</span>
                <DateField
                  required
                  value={accountForm.toDate}
                  onChange={(v) => setAccountForm((prev) => ({ ...prev, toDate: v }))}
                  placeholder="To"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                ["googleCost", "Google cost"],
                ["googleCostRefund", "Refund cost"],
                ["disputeAmount", "Dispute amount"],
                ["officeCost", "Office cost"]
              ].map(([field, label]) => (
                <label className="block" key={field}>
                  <span className="mb-1 block text-sm text-slate-700">{label}</span>
                  <input
                    className="input"
                    type="number"
                    min="0"
                    step="0.01"
                    value={accountForm[field]}
                    onChange={(e) => setAccountForm((prev) => ({ ...prev, [field]: e.target.value }))}
                  />
                </label>
              ))}
            </div>
            <button className="btn-secondary w-full" disabled={saving}>
              {saving ? "Saving..." : "Save account costs"}
            </button>
          </form>
        </section>
      </div>

      <section className="card">
        <h3 className="text-lg font-semibold">Generated invoices</h3>
        <div className="mb-4 flex flex-wrap items-end gap-3 rounded-lg bg-slate-50 p-3">
          <label className="block">
            <span className="mb-1 block text-xs text-slate-600">Type</span>
            <select
              className="input py-1 text-sm"
              value={listFilters.invoiceType}
              onChange={(e) => setListFilters((p) => ({ ...p, invoiceType: e.target.value }))}
            >
              <option value="">All</option>
              <option value="admin">Admin</option>
              <option value="operator">Operator</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-slate-600">Airport</span>
            <input
              className="input py-1 text-sm"
              value={listFilters.airport}
              onChange={(e) => setListFilters((p) => ({ ...p, airport: e.target.value }))}
              placeholder="Filter"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-slate-600">Created from</span>
            <DateField
              buttonClassName="py-1 text-sm"
              value={listFilters.fromDate}
              onChange={(v) => setListFilters((p) => ({ ...p, fromDate: v }))}
              placeholder="From"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-slate-600">Created to</span>
            <DateField
              buttonClassName="py-1 text-sm"
              value={listFilters.toDate}
              onChange={(v) => setListFilters((p) => ({ ...p, toDate: v }))}
              placeholder="To"
            />
          </label>
          <button type="button" className="btn-secondary text-sm" onClick={() => loadData()}>
            Apply filters
          </button>
        </div>
        {loading ? <Spinner label="Loading invoices..." /> : null}
        {!loading ? (
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Period</th>
                  <th className="px-3 py-2">Qty</th>
                  <th className="px-3 py-2">Booking total</th>
                  <th className="px-3 py-2">Payable</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((item) => (
                  <tr className="border-t border-slate-100" key={item._id}>
                    <td className="px-3 py-2">{item.invoiceType}</td>
                    <td className="px-3 py-2">
                      {new Date(item.fromDate).toLocaleDateString()} - {new Date(item.toDate).toLocaleDateString()}
                    </td>
                    <td className="px-3 py-2">{item.totals.qty}</td>
                    <td className="px-3 py-2">GBP {item.totals.bookingTotal.toFixed(2)}</td>
                    <td className="px-3 py-2 font-semibold">GBP {item.totals.payable.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <TableRowActionsMenu
                        align="right"
                        label="Export"
                        items={[
                          { label: "Download CSV", onClick: () => downloadInvoiceFile(token, item._id, "csv", setError) },
                          { label: "Download PDF", onClick: () => downloadInvoiceFile(token, item._id, "pdf", setError) }
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <section className="card">
        <h3 className="text-lg font-semibold">Account cost history</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="px-3 py-2">Airport</th>
                <th className="px-3 py-2">Period</th>
                <th className="px-3 py-2">Google</th>
                <th className="px-3 py-2">Dispute</th>
                <th className="px-3 py-2">Office</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((item) => (
                <tr key={item._id} className="border-t border-slate-100">
                  <td className="px-3 py-2">{item.airport}</td>
                  <td className="px-3 py-2">
                    {new Date(item.fromDate).toLocaleDateString()} - {new Date(item.toDate).toLocaleDateString()}
                  </td>
                  <td className="px-3 py-2">GBP {item.googleCost.toFixed(2)}</td>
                  <td className="px-3 py-2">GBP {item.disputeAmount.toFixed(2)}</td>
                  <td className="px-3 py-2">GBP {item.officeCost.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
