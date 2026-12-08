import { addDays, format, parse } from "date-fns";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { DateField } from "../../components/DateField.jsx";
import { SearchableTimeSelect } from "../../components/SearchableTimeSelect.jsx";
import { Spinner } from "../../components/Spinner.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";

const CSV_TEMPLATE = `price,reference,carReg,carMake,carModel,carColour,OutTerminal,RetTerminal,OutFltNo,InFltNo,firstName,surname,email,contactNumber,booked_at,depart_at,return_at,agent_id,airport,product_id
,REF-001,AB12CDE,Ford,Focus,Red,T1,T2,BA123,BA456,John,Smith,john@example.com,07123456789,2026-01-10,2026-01-15T10:00:00,2026-01-22T18:00:00,,STN,1
`;

function combineDateAndTime(dateStr, timeStr) {
  if (!dateStr || !timeStr) return "";
  const parts = String(dateStr)
    .trim()
    .split("-")
    .map((x) => parseInt(x, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return "";
  const [y, mo, d] = parts;
  const [hh = 0, mm = 0] = String(timeStr)
    .split(":")
    .map((x) => parseInt(x, 10));
  const local = new Date(y, mo - 1, d, Number.isFinite(hh) ? hh : 0, Number.isFinite(mm) ? mm : 0, 0, 0);
  if (Number.isNaN(local.getTime())) return "";
  return local.toISOString();
}

function ymdToday() {
  return format(new Date(), "yyyy-MM-dd");
}

function parseYmd(ymd) {
  if (!ymd || typeof ymd !== "string") return null;
  const d = parse(ymd.trim(), "yyyy-MM-dd", new Date());
  return Number.isNaN(d.getTime()) ? null : d;
}

function addDaysYmd(ymd, days) {
  const d = parseYmd(ymd);
  if (!d) return "";
  return format(addDays(d, days), "yyyy-MM-dd");
}

function createInitialStep1() {
  const t = ymdToday();
  return {
    supplierCode: "",
    websiteId: "",
    parkingDate: t,
    parkingTime: "00:00",
    collectDate: addDaysYmd(t, 7),
    collectTime: "00:00"
  };
}

const initialModal = {
  supplierPriceOverride: "",
  bookingRef: "",
  vehicleReg: "",
  vehicleMake: "",
  vehicleModel: "",
  vehicleColour: "",
  depTerminal: "",
  retTerminal: "",
  depFlight: "",
  retFlight: "",
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  passengers: 1,
  notes: ""
};

export const AddBookingPage = () => {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [tab, setTab] = useState("single");

  const [wizardStep, setWizardStep] = useState(1);
  const [supplierCodes, setSupplierCodes] = useState([]);
  const [codesLoading, setCodesLoading] = useState(true);
  /** Legacy `get_airport_websites`: rows from `tbl_websites` for selected airport `short_code`. */
  const [airportWebsites, setAirportWebsites] = useState([]);
  /** Legacy `get_agents()` options (appended after domains in the Agent dropdown). */
  const [agentOptions, setAgentOptions] = useState([]);
  const [airportAgentsLoading, setAirportAgentsLoading] = useState(false);
  const [step1, setStep1] = useState(() => createInitialStep1());
  const [stayIso, setStayIso] = useState({ departureAt: "", returnAt: "" });
  const [quotes, setQuotes] = useState([]);
  const [quotesLoading, setQuotesLoading] = useState(false);
  const [quotesError, setQuotesError] = useState("");

  const [modalRow, setModalRow] = useState(null);
  const [modalForm, setModalForm] = useState(initialModal);

  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [csvFile, setCsvFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  const loadMeta = useCallback(async () => {
    setCodesLoading(true);
    try {
      const res = await api.request("/bookings/admin/supplier-codes", {}, token);
      setSupplierCodes(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      setError(e.message);
      setSupplierCodes([]);
    } finally {
      setCodesLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  /** Legacy: airport change → GET `bookings/get_airport_websites?airport=…` repopulates Agent dropdown. */
  useEffect(() => {
    const airport = step1.supplierCode?.trim();
    if (!token || !airport) {
      setAirportWebsites([]);
      setAgentOptions([]);
      setStep1((s) => ({ ...s, websiteId: "" }));
      return;
    }
    let cancelled = false;
    setAirportAgentsLoading(true);
    (async () => {
      try {
        if (!cancelled) {
          setAirportWebsites([]);
          setAgentOptions([]);
        }
        const res = await api.request(
          `/bookings/admin/airport-websites?airport=${encodeURIComponent(airport)}`,
          {},
          token
        );
        if (cancelled) return;
        const data = res.data || {};
        setAirportWebsites(Array.isArray(data.websites) ? data.websites : []);
        setAgentOptions(Array.isArray(data.agents) ? data.agents : []);
      } catch {
        if (!cancelled) {
          setAirportWebsites([]);
          setAgentOptions([]);
        }
      } finally {
        if (!cancelled) setAirportAgentsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, step1.supplierCode]);

  const todayMin = ymdToday();

  const collectDateMin = step1.parkingDate && step1.parkingDate >= todayMin ? step1.parkingDate : todayMin;

  const resetWizard = () => {
    setWizardStep(1);
    setStep1(createInitialStep1());
    setStayIso({ departureAt: "", returnAt: "" });
    setQuotes([]);
    setQuotesError("");
    setModalRow(null);
    setModalForm(initialModal);
  };

  const handleContinue = async (e) => {
    e.preventDefault();
    setQuotesError("");
    setError("");
    const sup = step1.supplierCode.trim();
    if (!sup) {
      setQuotesError("Select an airport / supplier.");
      return;
    }
    if (!step1.parkingDate || !step1.collectDate) {
      setQuotesError("Parking from and collecting car dates are required.");
      return;
    }
    if (step1.parkingDate < todayMin) {
      setQuotesError("Parking from cannot be before today.");
      return;
    }
    const departureAt = combineDateAndTime(step1.parkingDate, step1.parkingTime);
    const returnAt = combineDateAndTime(step1.collectDate, step1.collectTime);
    if (!departureAt || !returnAt) {
      setQuotesError("Invalid date or time.");
      return;
    }
    if (new Date(returnAt) <= new Date(departureAt)) {
      setQuotesError("Return must be after parking from.");
      return;
    }

    setStayIso({ departureAt, returnAt });
    setQuotesLoading(true);
    try {
      const params = new URLSearchParams({
        supplierCode: sup,
        departureAt,
        returnAt
      });
      const wid = step1.websiteId.trim();
      if (wid && wid !== "*") params.set("websiteId", wid);
      const res = await api.request(`/bookings/admin/quoted-products?${params}`, {}, token);
      const rows = Array.isArray(res.data) ? res.data : [];
      setQuotes(rows);
      setWizardStep(2);
      if (rows.length === 0) {
        setQuotesError(
          "No products matched. Check: (1) Airport matches the product’s supplier code (Products table “Supplier” / parent — e.g. AIRPARK, not the city name). " +
            "(2) If you chose an Agent, the product must be set to that website under “Exclusively for website”, or ALL. " +
            "(3) Parking times must fall within the product’s opening hours. (4) Dates must not be in a close-out and pricing ranges must allow a quote."
        );
      } else {
        setQuotesError("");
      }
    } catch (err) {
      setQuotes([]);
      setQuotesError(err.message || "Could not load products.");
    } finally {
      setQuotesLoading(false);
    }
  };

  const openModal = (row) => {
    setModalRow(row);
    setModalForm({ ...initialModal });
    setError("");
  };

  const closeModal = () => {
    setModalRow(null);
    setModalForm(initialModal);
  };

  const submitModal = async (e) => {
    e.preventDefault();
    if (!modalRow || !stayIso.departureAt || !stayIso.returnAt) return;
    setSubmitting(true);
    setError("");
    setMessage("");
    const first = modalForm.firstName?.trim() || "";
    const last = modalForm.lastName?.trim() || "";
    if (!first) {
      setError("First name is required.");
      setSubmitting(false);
      return;
    }
    if (!last) {
      setError("Surname is required.");
      setSubmitting(false);
      return;
    }
    const name = `${first} ${last}`.trim();
    if (!modalForm.vehicleReg?.trim()) {
      setError("Car registration is required.");
      setSubmitting(false);
      return;
    }
    if (!modalForm.vehicleMake?.trim()) {
      setError("Car manufacturer is required.");
      setSubmitting(false);
      return;
    }
    if (!modalForm.vehicleModel?.trim()) {
      setError("Car model is required.");
      setSubmitting(false);
      return;
    }
    if (!modalForm.vehicleColour?.trim()) {
      setError("Car colour is required.");
      setSubmitting(false);
      return;
    }
    const depT = modalForm.depTerminal?.trim() || "";
    const retT = modalForm.retTerminal?.trim() || "";
    if (depT.length > 2) {
      setError("Departure terminal must be at most 2 characters.");
      setSubmitting(false);
      return;
    }
    if (retT.length > 2) {
      setError("Return terminal must be at most 2 characters.");
      setSubmitting(false);
      return;
    }
    const depF = modalForm.depFlight?.trim() || "";
    const retF = modalForm.retFlight?.trim() || "";
    if (depF.length > 10) {
      setError("Departure flight number must be at most 10 characters.");
      setSubmitting(false);
      return;
    }
    if (retF.length > 10) {
      setError("Return flight number must be at most 10 characters.");
      setSubmitting(false);
      return;
    }
    const paxRaw = modalForm.passengers;
    const pax =
      paxRaw === "" || paxRaw == null || (typeof paxRaw === "string" && paxRaw.trim() === "")
        ? 1
        : Number(typeof paxRaw === "string" ? paxRaw.trim() : paxRaw);
    if (!Number.isFinite(pax) || pax < 1 || pax > 12) {
      setError("Passengers must be a whole number from 1 to 12, or leave blank to use 1 (legacy default).");
      setSubmitting(false);
      return;
    }
    const emailTrim = modalForm.email?.trim() || "";
    if (emailTrim) {
      if (emailTrim.length > 120) {
        setError("Email must be at most 120 characters.");
        setSubmitting(false);
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
        setError("Enter a valid email address, or leave email blank for a generated address.");
        setSubmitting(false);
        return;
      }
    }
    const phoneTrim = modalForm.phone?.trim() || "";
    if (phoneTrim.length > 40) {
      setError("Contact number must be at most 40 characters, or leave blank.");
      setSubmitting(false);
      return;
    }
    const notesTrim = modalForm.notes?.trim() || "";
    if (notesTrim.length > 16000) {
      setError("Notes must be at most 16000 characters.");
      setSubmitting(false);
      return;
    }
    const po = modalForm.supplierPriceOverride?.trim();
    if (po !== "" && (Number.isNaN(Number(po)) || Number(po) <= 0)) {
      setError("Price override must be a positive number, or leave blank to use the quoted price.");
      setSubmitting(false);
      return;
    }
    const body = {
      customerName: name,
      email: emailTrim || undefined,
      phone: phoneTrim || undefined,
      vehicleReg: modalForm.vehicleReg.trim(),
      vehicleMake: modalForm.vehicleMake.trim(),
      vehicleModel: modalForm.vehicleModel.trim(),
      vehicleColour: modalForm.vehicleColour.trim(),
      departureTerminal: depT || undefined,
      returnTerminal: retT || undefined,
      departureFlightNumber: depF || undefined,
      returnFlightNumber: retF || undefined,
      departureAt: stayIso.departureAt,
      returnAt: stayIso.returnAt,
      passengers: pax,
      productId: modalRow.productId,
      notes: notesTrim || undefined,
      ...(modalForm.bookingRef?.trim() ? { bookingRef: modalForm.bookingRef.trim() } : {}),
      ...(po !== "" && !Number.isNaN(Number(po)) ? { supplierPriceOverride: Number(po) } : {})
    };
    try {
      const res = await api.request("/bookings/admin", { method: "POST", body: JSON.stringify(body) }, token);
      const ref = res.data?.bookingRef;
      const showRef = ref && ref !== "undefined" ? ref : res.data?._id;
      closeModal();
      resetWizard();
      navigate("/admin/bookings", {
        state: { flashMessage: `Booking created: ${showRef || "OK"}.` }
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const downloadTemplate = () => {
    const blob = new Blob([CSV_TEMPLATE], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "bookings-import-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const submitCsv = async (e) => {
    e.preventDefault();
    if (!csvFile) {
      setError("Choose a CSV file.");
      return;
    }
    setImporting(true);
    setError("");
    setImportResult(null);
    const fd = new FormData();
    fd.append("file", csvFile);
    try {
      const res = await api.request("/bookings/import-csv", { method: "POST", body: fd }, token);
      setImportResult(res.data);
      setMessage(`Import finished: ${res.data?.createdCount ?? 0} created, ${res.data?.errorCount ?? 0} failed.`);
      setCsvFile(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setImporting(false);
    }
  };

  const step1Busy =
    codesLoading || (Boolean(step1.supplierCode?.trim()) && airportAgentsLoading);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-slate-500">
            <Link to="/admin" className="text-brand-800 hover:underline">
              Home
            </Link>
            <span className="mx-2 text-slate-300">/</span>
            <Link to="/admin/bookings" className="text-brand-800 hover:underline">
              Bookings
            </Link>
            <span className="mx-2 text-slate-300">/</span>
            <span>Add booking</span>
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">Bookings</h1>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
            tab === "single" ? "bg-brand-700 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          }`}
          onClick={() => setTab("single")}
        >
          Add booking
        </button>
        <button
          type="button"
          className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
            tab === "csv" ? "bg-brand-700 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          }`}
          onClick={() => setTab("csv")}
        >
          CSV import
        </button>
      </div>

      {error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" role="status">
          {message}
        </p>
      ) : null}

      {tab === "single" ? (
        <section className="card space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Add booking</h2>
            <p className="mt-1 text-sm text-slate-600">Step {wizardStep} of 2 — products are quoted from your dates.</p>
          </div>

          {wizardStep === 1 ? (
            <form className="space-y-6" onSubmit={handleContinue}>
              {step1Busy ? <Spinner label="Loading airports and agent list…" /> : null}
              {quotesError && wizardStep === 1 ? (
                <p className="text-sm text-amber-700" role="status">
                  {quotesError}
                </p>
              ) : null}

              <div className="grid gap-6 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Airport</span>
                  <select
                    className="input mt-1"
                    required
                    disabled={codesLoading}
                    value={step1.supplierCode}
                    onChange={(e) => {
                      const v = e.target.value;
                      setStep1((s) => ({
                        ...s,
                        supplierCode: v,
                        websiteId: v.trim() ? "*" : ""
                      }));
                    }}
                  >
                    <option value="">Select airport (supplier code)</option>
                    {supplierCodes.map((c) => (
                      <option key={c} value={c}>
                        ({c})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Agent</span>
                  <select
                    className="input mt-1"
                    disabled={!step1.supplierCode?.trim() || airportAgentsLoading}
                    value={step1.websiteId}
                    onChange={(e) => setStep1((s) => ({ ...s, websiteId: e.target.value }))}
                    title="Legacy: websites for this airport (domain = option value), then static agents. “All” does not filter by exclusive website; a domain filters products to that site’s exclusives."
                  >
                    {!step1.supplierCode?.trim() ? (
                      <option value="">Select airport first</option>
                    ) : null}
                    <option value="*">All</option>
                    {airportWebsites.map((w) => (
                      <option key={`${w.id}-${w.domain}`} value={w.domain}>
                        {w.domain}
                      </option>
                    ))}
                    {agentOptions.map((a) => (
                      <option key={`agent-${a.value}-${a.label}`} value={a.value}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Parking from</span>
                  <DateField
                    className="mt-1"
                    variant="muted"
                    required
                    min={todayMin}
                    value={step1.parkingDate}
                    onChange={(v) => {
                      setStep1((s) => {
                        if (!v) return { ...s, parkingDate: v };
                        const clamped = v < todayMin ? todayMin : v;
                        let collect = s.collectDate;
                        const pd = parseYmd(clamped);
                        const cd = parseYmd(collect);
                        if (pd && (!cd || cd <= pd)) {
                          collect = format(addDays(pd, 7), "yyyy-MM-dd");
                        }
                        return { ...s, parkingDate: clamped, collectDate: collect };
                      });
                    }}
                    placeholder="Parking from"
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Timing</span>
                  <SearchableTimeSelect
                    id="add-booking-parking-time"
                    className="mt-1"
                    value={step1.parkingTime}
                    onChange={(v) => setStep1((s) => ({ ...s, parkingTime: v }))}
                    disabled={step1Busy}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Collecting car</span>
                  <DateField
                    className="mt-1"
                    variant="muted"
                    required
                    min={collectDateMin}
                    value={step1.collectDate}
                    onChange={(v) => {
                      setStep1((s) => {
                        const park = s.parkingDate || todayMin;
                        if (!v) return { ...s, collectDate: v };
                        const floor = v < park ? park : v;
                        return { ...s, collectDate: floor };
                      });
                    }}
                    placeholder="Collecting car"
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Timing</span>
                  <SearchableTimeSelect
                    id="add-booking-collect-time"
                    className="mt-1"
                    value={step1.collectTime}
                    onChange={(v) => setStep1((s) => ({ ...s, collectTime: v }))}
                    disabled={step1Busy}
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                <button type="submit" className="btn-primary" disabled={quotesLoading || step1Busy}>
                  {quotesLoading ? "Loading…" : "Continue"}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {quotesError ? (
                <p className="text-sm text-amber-700" role="status">
                  {quotesError}
                </p>
              ) : null}

              <div className="overflow-hidden rounded-lg border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                        Product name
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                        Price
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {quotes.map((row) => (
                      <tr key={row.productId}>
                        <td className="px-4 py-3 text-slate-900">{row.name}</td>
                        <td className="px-4 py-3 text-slate-800">{Number(row.price).toFixed(2)}</td>
                        <td className="px-4 py-3 text-right">
                          <button type="button" className="btn-primary text-sm" onClick={() => openModal(row)}>
                            Book now
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setWizardStep(1);
                  setQuotesError("");
                }}
              >
                Previous
              </button>
            </div>
          )}
        </section>
      ) : (
        <section className="card space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Import from CSV</h2>
          <p className="text-sm text-slate-600">
            First row must be headers.{" "}
            <code className="rounded bg-slate-100 px-1 text-xs">
              price, reference, carReg, carMake, carModel, carColour, OutTerminal, RetTerminal, OutFltNo, InFltNo,
              firstName, surname, email, contactNumber, booked_at, depart_at, return_at, agent_id, airport, product_id
            </code>
          </p>
          <button type="button" className="btn-secondary text-sm" onClick={downloadTemplate}>
            Download example CSV
          </button>
          <form className="space-y-3" onSubmit={submitCsv}>
            <label className="block text-sm font-medium text-slate-700">
              CSV file
              <input
                type="file"
                accept=".csv,text/csv"
                className="mt-1 block w-full text-sm text-slate-600"
                onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <button type="submit" className="btn-primary" disabled={importing}>
              {importing ? "Importing…" : "Upload and import"}
            </button>
          </form>

          {importResult?.errors?.length ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-sm font-semibold text-amber-900">Row errors</p>
              <ul className="mt-2 max-h-48 list-inside list-disc overflow-y-auto text-xs text-amber-950">
                {importResult.errors.map((er, i) => (
                  <li key={i}>
                    Row {er.row}: {er.message}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      )}

      {modalRow ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-booking-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <h2 id="add-booking-modal-title" className="text-lg font-semibold text-slate-900">
                Add booking
              </h2>
              <button
                type="button"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                onClick={closeModal}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <form className="mt-6 space-y-6" onSubmit={submitModal}>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="text-slate-600">
                    Enter new price if required (currently set to £{Number(modalRow.price).toFixed(2)}). Leave blank if
                    price is correct.
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="input mt-1"
                    placeholder="Price override"
                    value={modalForm.supplierPriceOverride}
                    onChange={(e) => setModalForm((f) => ({ ...f, supplierPriceOverride: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  <span className="text-slate-600">Enter booking reference if required, leave blank to create new.</span>
                  <input
                    type="text"
                    className="input mt-1"
                    placeholder="Booking reference"
                    value={modalForm.bookingRef}
                    onChange={(e) => setModalForm((f) => ({ ...f, bookingRef: e.target.value }))}
                  />
                </label>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-800">Car details</h3>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Car registration</span>
                    <input
                      type="text"
                      className="input mt-1"
                      required
                      placeholder="Car registration"
                      value={modalForm.vehicleReg}
                      onChange={(e) => setModalForm((f) => ({ ...f, vehicleReg: e.target.value }))}
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Car manufacturer</span>
                    <input
                      type="text"
                      className="input mt-1"
                      required
                      placeholder="Car manufacturer"
                      value={modalForm.vehicleMake}
                      onChange={(e) => setModalForm((f) => ({ ...f, vehicleMake: e.target.value }))}
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Car model</span>
                    <input
                      type="text"
                      className="input mt-1"
                      required
                      placeholder="Car model"
                      value={modalForm.vehicleModel}
                      onChange={(e) => setModalForm((f) => ({ ...f, vehicleModel: e.target.value }))}
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Car colour</span>
                    <input
                      type="text"
                      className="input mt-1"
                      required
                      maxLength={50}
                      placeholder="Car colour"
                      value={modalForm.vehicleColour}
                      onChange={(e) => setModalForm((f) => ({ ...f, vehicleColour: e.target.value }))}
                    />
                  </label>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-800">Flight details</h3>
                <p className="mt-1 text-xs text-slate-500">
                  When filled: terminals up to 2 characters, flight numbers up to 10.
                </p>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Departure terminal</span>
                    <input
                      type="text"
                      className="input mt-1"
                      maxLength={2}
                      placeholder="e.g. T1"
                      value={modalForm.depTerminal}
                      onChange={(e) => setModalForm((f) => ({ ...f, depTerminal: e.target.value }))}
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Return terminal</span>
                    <input
                      type="text"
                      className="input mt-1"
                      maxLength={2}
                      placeholder="e.g. T2"
                      value={modalForm.retTerminal}
                      onChange={(e) => setModalForm((f) => ({ ...f, retTerminal: e.target.value }))}
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Departure flight number</span>
                    <input
                      type="text"
                      className="input mt-1"
                      maxLength={10}
                      placeholder="Departure flight number"
                      value={modalForm.depFlight}
                      onChange={(e) => setModalForm((f) => ({ ...f, depFlight: e.target.value }))}
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Return flight number</span>
                    <input
                      type="text"
                      className="input mt-1"
                      maxLength={10}
                      placeholder="Return flight number"
                      value={modalForm.retFlight}
                      onChange={(e) => setModalForm((f) => ({ ...f, retFlight: e.target.value }))}
                    />
                  </label>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-800">Customer details</h3>
                <p className="mt-1 text-xs text-slate-500">
                 Leave email blank for a generated address; if you
                  enter an email it must be valid (max 120 characters).
                </p>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">First name</span>
                    <input
                      type="text"
                      className="input mt-1"
                      required
                      placeholder="First name"
                      value={modalForm.firstName}
                      onChange={(e) => setModalForm((f) => ({ ...f, firstName: e.target.value }))}
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Surname</span>
                    <input
                      type="text"
                      className="input mt-1"
                      required
                      placeholder="Surname"
                      value={modalForm.lastName}
                      onChange={(e) => setModalForm((f) => ({ ...f, lastName: e.target.value }))}
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Email (optional)</span>
                    <input
                      type="email"
                      className="input mt-1"
                      maxLength={120}
                      placeholder="Email"
                      value={modalForm.email}
                      onChange={(e) => setModalForm((f) => ({ ...f, email: e.target.value }))}
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="font-medium text-slate-700">Contact number (optional)</span>
                    <input
                      type="text"
                      className="input mt-1"
                      maxLength={40}
                      placeholder="Contact number"
                      value={modalForm.phone}
                      onChange={(e) => setModalForm((f) => ({ ...f, phone: e.target.value }))}
                    />
                  </label>
                  <label className="flex flex-col gap-2 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700">Passengers (optional — defaults to 1)</span>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      className="input max-w-[120px]"
                      placeholder="1 if blank"
                      value={modalForm.passengers}
                      onChange={(e) => setModalForm((f) => ({ ...f, passengers: e.target.value }))}
                    />
                  </label>
                </div>
              </div>

              <label className="block text-sm">
                <span className="font-medium text-slate-700">Notes (optional)</span>
                <textarea
                  className="input mt-1 min-h-[72px]"
                  maxLength={16000}
                  value={modalForm.notes}
                  onChange={(e) => setModalForm((f) => ({ ...f, notes: e.target.value }))}
                />
              </label>

              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" className="btn-secondary" onClick={closeModal}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={submitting}>
                  {submitting ? "Saving…" : "Continue"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
};
