import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ProductLogoField } from "../../components/ProductLogoField.jsx";
import { Spinner } from "../../components/Spinner.jsx";
import { SHIFT_TIME_OPTIONS } from "../../constants/shiftTimes.js";
import { api } from "../../services/api.js";

const STEPS = [
  { id: 0, title: "Contact information" },
  { id: 1, title: "Key information" },
  { id: 2, title: "Availability" },
  { id: 3, title: "Information" },
  { id: 4, title: "Trusted scores" },
  { id: 5, title: "Email confirmation" },
  { id: 6, title: "Capacity" },
  { id: 7, title: "Addons" }
];

const CAPACITY_ADJUST = [
  { value: "0", label: "Do not adjust prices" },
  { value: "1", label: "Adjust by product capacity" },
  { value: "2", label: "Adjust by operator capacity" }
];

const initialForm = () => ({
  code: "",
  name: "",
  telephone: "",
  addressLine: "",
  postcode: "",
  parentCode: "",
  airport: "*",
  latitude: "",
  longitude: "",
  operatorId: "",
  logo: "",
  distanceMiles: "",
  transferTime: "",
  parkingType: "park-and-ride",
  noticePeriod: "",
  openingTime: "0247",
  closingTime: "0247",
  commission: "",
  exclusiveWebsiteId: "*",
  linkedProductCode: "",
  linkedPriceAmount: "0",
  getLimiterTime: "",
  directions: "",
  introduction: "",
  information: "",
  securityMeasures: "",
  arrivalProcedures: "",
  departureProcedures: "",
  disabledFacilities: "",
  transfers: "",
  dailyRate: "0",
  scoreAccessibility: "0",
  scoreEfficiency: "0",
  scoreSecurity: "0",
  usefulInformation: "",
  driverContact: "",
  parkingFacilityContact: "",
  whatToDoWhenYouArrive: "",
  whatToDoWhenYouReturn: "",
  securityInformation: "",
  capacity: "0",
  adjustPricesByCapacity: "0",
  capacityThresholdOne: "0",
  capacityThresholdTwo: "0",
  capacityThresholdOneIncrease: "0",
  capacityThresholdTwoIncrease: "0",
  addons: [{ name: "", price: "", description: "" }]
});

const codePattern = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

function validateStep(step, form) {
  const err = [];
  if (step === 0) {
    const c = form.code.trim();
    if (c.length < 2) err.push("Product code must be at least 2 characters.");
    else if (!codePattern.test(c)) err.push("Product code: use letters, digits, hyphen or underscore only.");
    if (form.name.trim().length < 2) err.push("Name must be at least 2 characters.");
    if (form.addressLine.trim().length < 2) err.push("Address must be at least 2 characters.");
    if (!String(form.airport).trim()) err.push("Choose an API airport (or NONE).");
    const latS = String(form.latitude ?? "").trim();
    const lonS = String(form.longitude ?? "").trim();
    if (latS !== "") {
      const lat = Number(latS);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) err.push("Latitude must be a number between -90 and 90.");
    }
    if (lonS !== "") {
      const lon = Number(lonS);
      if (!Number.isFinite(lon) || lon < -180 || lon > 180) err.push("Longitude must be a number between -180 and 180.");
    }
  }
  if (step === 1) {
    const dm = String(form.distanceMiles ?? "").trim();
    if (dm !== "") {
      const n = Number(dm);
      if (!Number.isFinite(n) || n < 0) err.push("Distance to airport (miles) must be a number ≥ 0.");
    }
    const tt = String(form.transferTime ?? "").trim();
    if (tt !== "") {
      const n = Number(tt);
      if (!Number.isFinite(n) || n < 0) err.push("Transfer time must be a number ≥ 0 (minutes).");
    }
  }
  if (step === 2) {
    const np = String(form.noticePeriod ?? "").trim();
    if (np !== "") {
      const n = Number(np);
      if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) err.push("Notice period must be a whole number of hours ≥ 0.");
    }
    const com = String(form.commission ?? "").trim();
    if (com !== "") {
      const n = Number(com);
      if (!Number.isFinite(n) || n < 0) err.push("Commission must be a number ≥ 0.");
    }
  }
  if (step === 4) {
    const dr = Number(form.dailyRate);
    if (Number.isNaN(dr) || dr < 0) err.push("Price score / daily rate must be a number ≥ 0.");
    for (const [label, key] of [
      ["Accessibility score", "scoreAccessibility"],
      ["Efficiency score", "scoreEfficiency"],
      ["Security score", "scoreSecurity"]
    ]) {
      const n = Number(form[key]);
      if (Number.isNaN(n) || n < 0 || n > 100) err.push(`${label} must be between 0 and 100.`);
    }
  }
  if (step === 6) {
    const cap = Number(form.capacity);
    if (!Number.isInteger(cap) || cap < 0) err.push("Capacity must be a whole number ≥ 0.");
    const adj = Number(form.adjustPricesByCapacity);
    if (![0, 1, 2].includes(adj)) err.push("Choose a valid capacity pricing mode.");
    const pctNum = (v, label, max) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > max) {
        err.push(`${label} must be a number between 0 and ${max}.`);
      }
    };
    pctNum(form.capacityThresholdOne, "Capacity threshold one (%)", 100);
    pctNum(form.capacityThresholdTwo, "Capacity threshold two (%)", 100);
    pctNum(form.capacityThresholdOneIncrease, "Increase prices by (%) — threshold one", 100);
    pctNum(form.capacityThresholdTwoIncrease, "Increase prices by (%) — threshold two", 100);
  }
  if (step === 7) {
    form.addons.forEach((a, i) => {
      const n = (a.name || "").trim();
      if (!n) return;
      const p = Number(a.price);
      if (Number.isNaN(p) || p < 0) err.push(`Addon row ${i + 1}: price must be a number ≥ 0.`);
    });
  }
  return err;
}

function buildPayload(form) {
  const addons = (form.addons || [])
    .filter((a) => (a.name || "").trim() !== "")
    .map((a) => ({
      name: a.name.trim(),
      price: Number(a.price) || 0,
      description: (a.description || "").trim()
    }));

  const numStr = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? String(n) : "";
  };

  const latStr = String(form.latitude ?? "").trim();
  const lonStr = String(form.longitude ?? "").trim();
  const latN = latStr === "" ? "" : Number(latStr);
  const lonN = lonStr === "" ? "" : Number(lonStr);

  return {
    code: form.code.trim().toUpperCase(),
    supplierCode: String(form.parentCode || "").trim().toUpperCase(),
    name: form.name.trim(),
    airport: String(form.airport || "").trim(),
    location: form.addressLine.trim(),
    addressLine: form.addressLine.trim(),
    postcode: form.postcode.trim(),
    telephone: form.telephone.trim(),
    latitude: latStr === "" ? "" : Number.isFinite(latN) ? String(latN) : "",
    longitude: lonStr === "" ? "" : Number.isFinite(lonN) ? String(lonN) : "",
    logo: form.logo.trim(),
    operatorId: form.operatorId === "" ? "*" : form.operatorId,
    parkingType: form.parkingType,
    distanceMiles: String(form.distanceMiles ?? "").trim() === "" ? "" : numStr(form.distanceMiles),
    transferTime: String(form.transferTime ?? "").trim() === "" ? "" : numStr(form.transferTime),
    noticePeriod: String(form.noticePeriod ?? "").trim() === "" ? "" : numStr(form.noticePeriod),
    openingTime: form.openingTime,
    closingTime: form.closingTime,
    commission: String(form.commission ?? "").trim() === "" ? "" : numStr(form.commission),
    exclusiveWebsiteId: form.exclusiveWebsiteId,
    linkedProductCode: form.linkedProductCode.trim(),
    linkedPriceAmount: Number(form.linkedPriceAmount) || 0,
    getLimiterTime: form.getLimiterTime,
    directions: form.directions,
    introduction: form.introduction,
    information: form.information,
    securityMeasures: form.securityMeasures,
    arrivalProcedures: form.arrivalProcedures,
    departureProcedures: form.departureProcedures,
    disabledFacilities: form.disabledFacilities,
    transfers: form.transfers,
    dailyRate: Number(form.dailyRate) || 0,
    scoreAccessibility: Number(form.scoreAccessibility) || 0,
    scoreEfficiency: Number(form.scoreEfficiency) || 0,
    scoreSecurity: Number(form.scoreSecurity) || 0,
    usefulInformation: form.usefulInformation,
    driverContact: form.driverContact,
    parkingFacilityContact: form.parkingFacilityContact,
    whatToDoWhenYouArrive: form.whatToDoWhenYouArrive,
    whatToDoWhenYouReturn: form.whatToDoWhenYouReturn,
    securityInformation: form.securityInformation,
    capacity: Number(form.capacity) || 0,
    adjustPricesByCapacity: Number(form.adjustPricesByCapacity) || 0,
    capacityThresholdOne: Number(form.capacityThresholdOne) || 0,
    capacityThresholdTwo: Number(form.capacityThresholdTwo) || 0,
    capacityThresholdOneIncrease: Number(form.capacityThresholdOneIncrease) || 0,
    capacityThresholdTwoIncrease: Number(form.capacityThresholdTwoIncrease) || 0,
    addons
  };
}

function mapApiProductToForm(p) {
  const addonRows =
    (p.addons || []).length > 0
      ? p.addons.map((a) => ({
          name: a.name || "",
          price: a.price != null && a.price !== "" ? String(a.price) : "",
          description: a.description || ""
        }))
      : [{ name: "", price: "", description: "" }];

  const thresh = (v) => (v == null || v === "" ? "0" : String(v));
  const nzStr = (v) => (v != null && v !== "" ? String(v) : "");

  return {
    code: (p.code || "").trim(),
    name: p.name || "",
    telephone: p.telephone || "",
    addressLine: p.addressLine ?? "",
    postcode: p.postcode ?? "",
    parentCode: p.supplierCode || "",
    airport: p.airport != null && p.airport !== "" ? p.airport : "*",
    latitude: nzStr(p.latitude),
    longitude: nzStr(p.longitude),
    operatorId: p.operatorId || "",
    logo: p.logo || "",
    distanceMiles: nzStr(p.distanceMiles),
    transferTime: nzStr(p.transferTime),
    parkingType: p.parkingType || "park-and-ride",
    noticePeriod: nzStr(p.noticePeriod),
    openingTime: p.openingTime || "0247",
    closingTime: p.closingTime || "0247",
    commission: nzStr(p.commission),
    exclusiveWebsiteId:
      p.exclusiveWebsiteId != null && p.exclusiveWebsiteId !== "" && p.exclusiveWebsiteId !== "*"
        ? String(p.exclusiveWebsiteId)
        : "*",
    linkedProductCode: p.linkedProductCode || "",
    linkedPriceAmount: p.linkedPriceAmount != null ? String(p.linkedPriceAmount) : "0",
    getLimiterTime: p.getLimiterTime || "",
    directions: p.directions || "",
    introduction: p.introduction || "",
    information: p.information || "",
    securityMeasures: p.securityMeasures || "",
    arrivalProcedures: p.arrivalProcedures || "",
    departureProcedures: p.departureProcedures || "",
    disabledFacilities: p.disabledFacilities || "",
    transfers: p.transfers || "",
    dailyRate: p.dailyRate != null ? String(p.dailyRate) : "0",
    scoreAccessibility: p.scoreAccessibility != null ? String(p.scoreAccessibility) : "0",
    scoreEfficiency: p.scoreEfficiency != null ? String(p.scoreEfficiency) : "0",
    scoreSecurity: p.scoreSecurity != null ? String(p.scoreSecurity) : "0",
    usefulInformation: p.usefulInformation || "",
    driverContact: p.driverContact || "",
    parkingFacilityContact: p.parkingFacilityContact || "",
    whatToDoWhenYouArrive: p.whatToDoWhenYouArrive || "",
    whatToDoWhenYouReturn: p.whatToDoWhenYouReturn || "",
    securityInformation: p.securityInformation || "",
    capacity: p.capacity != null ? String(p.capacity) : "0",
    adjustPricesByCapacity: String(p.adjustPricesByCapacity ?? 0),
    capacityThresholdOne: thresh(p.capacityThresholdOne),
    capacityThresholdTwo: thresh(p.capacityThresholdTwo),
    capacityThresholdOneIncrease: thresh(p.capacityThresholdOneIncrease),
    capacityThresholdTwoIncrease: thresh(p.capacityThresholdTwoIncrease),
    addons: addonRows
  };
}

/**
 * @param {{ variant?: 'modal' | 'page', mode?: 'create' | 'edit', productId?: string, open?: boolean, token: string, onDismiss: () => void, onFinished?: () => void }} props
 */
export function ProductFormWizard({
  variant = "modal",
  mode = "create",
  productId,
  open = true,
  token,
  onDismiss,
  onFinished
}) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(initialForm);
  const [stepErrors, setStepErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [loadingProduct, setLoadingProduct] = useState(mode === "edit");

  const [supplierCodes, setSupplierCodes] = useState([]);
  const [websites, setWebsites] = useState([]);
  const [operators, setOperators] = useState([]);
  const [refsError, setRefsError] = useState("");

  const loadRefs = useCallback(async () => {
    if (!token) return;
    try {
      const [supRes, webRes, opRes] = await Promise.all([
        api.request("/suppliers?limit=100&page=1", {}, token),
        api.request("/websites?limit=100&page=1", {}, token),
        api.request("/operators?limit=100&page=1", {}, token)
      ]);
      setSupplierCodes((Array.isArray(supRes.data) ? supRes.data : []).map((s) => ({ code: s.code, name: s.name || s.code })));
      setWebsites(Array.isArray(webRes.data) ? webRes.data : []);
      setOperators(Array.isArray(opRes.data) ? opRes.data : []);
      setRefsError("");
    } catch (e) {
      setSupplierCodes([]);
      setWebsites([]);
      setOperators([]);
      setRefsError(typeof e?.message === "string" ? e.message : "Could not load suppliers, websites, or operators.");
    }
  }, [token]);

  /** Reset create flow when the modal opens — reference data is loaded separately when `token` is ready. */
  useEffect(() => {
    if (mode === "create" && variant === "modal" && open) {
      setStep(0);
      setForm(initialForm());
      setStepErrors([]);
      setSubmitError("");
      setLoadError("");
      setRefsError("");
    }
  }, [mode, variant, open]);

  /** Load suppliers / websites / operators whenever this wizard view is active and the user is authenticated. */
  useEffect(() => {
    if (!token) return;
    const needRefs =
      (mode === "create" && variant === "modal" && open) || (mode === "edit" && Boolean(productId));
    if (!needRefs) return;
    loadRefs();
  }, [token, mode, variant, open, productId, loadRefs]);

  useEffect(() => {
    if (mode !== "edit" || !productId || !token) return;
    let cancelled = false;
    (async () => {
      setLoadingProduct(true);
      setLoadError("");
      setSubmitError("");
      try {
        const res = await api.request(`/products/${productId}`, {}, token);
        if (cancelled) return;
        setForm(mapApiProductToForm(res.data));
      } catch (e) {
        if (!cancelled) setLoadError(e.message);
      } finally {
        if (!cancelled) setLoadingProduct(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, productId, token]);

  const goNext = () => {
    const e = validateStep(step, form);
    setStepErrors(e);
    if (e.length) return;
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const goPrev = () => {
    setStepErrors([]);
    setStep((s) => Math.max(0, s - 1));
  };

  const submit = async (e) => {
    e.preventDefault();
    const allErr = [];
    for (let s = 0; s < STEPS.length; s++) {
      allErr.push(...validateStep(s, form));
    }
    if (allErr.length) {
      setStepErrors(allErr);
      setSubmitError("Fix the issues above. First problem is on an earlier step—use the step list to review.");
      return;
    }
    setSaving(true);
    setSubmitError("");
    try {
      if (mode === "edit" && productId) {
        const payload = buildPayload(form);
        const { code: _c, ...patchBody } = payload;
        await api.request(`/products/${productId}`, { method: "PATCH", body: JSON.stringify(patchBody) }, token);
      } else {
        await api.request("/products", { method: "POST", body: JSON.stringify(buildPayload(form)) }, token);
      }
      onFinished?.();
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (variant === "modal" && !open) return null;

  if (mode === "edit" && loadingProduct) {
    return variant === "modal" ? (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
        <Spinner label="Loading product…" />
      </div>
    ) : (
      <Spinner label="Loading product…" />
    );
  }

  if (mode === "edit" && loadError) {
    const errBox = (
      <div className="card max-w-lg space-y-3">
        <p className="text-sm text-rose-700" role="alert">
          {loadError}
        </p>
        <button type="button" className="btn-secondary text-sm" onClick={onDismiss}>
          Back to products
        </button>
      </div>
    );
    return variant === "modal" ? (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">{errBox}</div>
    ) : (
      errBox
    );
  }

  const field = (label, child, hint) => (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      {hint ? <p className="mb-1 text-xs text-slate-500">{hint}</p> : null}
      {child}
    </label>
  );

  const textInput = (key, placeholder, extra = {}) => (
    <input
      className="input"
      value={form[key]}
      onChange={(ev) => setForm((f) => ({ ...f, [key]: ev.target.value }))}
      placeholder={placeholder}
      {...extra}
    />
  );

  const ta = (key, rows = 3) => (
    <textarea
      className="input min-h-[72px]"
      rows={rows}
      value={form[key]}
      onChange={(ev) => setForm((f) => ({ ...f, [key]: ev.target.value }))}
    />
  );

  const websiteAirOptions = websites.map((w) => ({
    value: w.shortCode || w.code || String(w.id),
    label: `${w.airportName || w.webName || ""} (${w.shortCode || w.code || w.id})`
  }));

  const outerClass =
    variant === "modal"
      ? "fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4"
      : "";

  const cardClass =
    variant === "page"
      ? "card flex max-h-[92vh] w-full min-w-0 flex-col overflow-hidden"
      : "card flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden";

  const inner = (
    <div className={cardClass}>
        <div className="border-b border-slate-100 px-4 py-3 sm:px-5">
          <h3 className="text-lg font-semibold text-slate-900">
            {mode === "edit" ? "Edit product" : "Add product"}
          </h3>
          <p className="text-sm text-slate-600">
            Complete each step in order, then save on the last step. Your entries are checked when you submit.
            {mode === "edit" ? " The product code cannot be changed." : ""}
          </p>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden md:flex-row">
          <nav
            className="shrink-0 border-b border-slate-100 pb-2 md:w-52 md:border-b-0 md:border-r md:pr-3 md:pb-0"
            aria-label="Wizard steps"
          >
            <ol className="space-y-1">
              {STEPS.map((s, idx) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setStep(idx);
                      setStepErrors([]);
                    }}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition ${
                      step === idx
                        ? "bg-brand-100 font-medium text-brand-900"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700">
                      {idx + 1}
                    </span>
                    <span className="leading-tight">{s.title}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>

          <form className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-5" onSubmit={step === STEPS.length - 1 ? submit : (ev) => ev.preventDefault()}>
            {step === 0 ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <h4 className="text-base font-semibold text-slate-900">Contact information</h4>
                  {variant === "page" ? (
                    <Link
                      to="/admin/products"
                      className="shrink-0 text-sm font-medium text-brand-800 hover:underline"
                    >
                      ← Products
                    </Link>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-6">
                  <div className="min-w-0 md:col-span-2">
                    {field(
                      "Product code",
                      <input
                        className="input w-full bg-slate-50"
                        value={form.code}
                        disabled={mode === "edit"}
                        onChange={(ev) => (mode === "edit" ? null : setForm((f) => ({ ...f, code: ev.target.value })))}
                        placeholder="e.g. LHR-MG-01"
                      />
                    )}
                  </div>
                  <div className="min-w-0 md:col-span-2">
                    {field("Name", textInput("name", "Display name"))}
                  </div>
                  <div className="min-w-0 md:col-span-2">
                    {field("Telephone", textInput("telephone", "Optional"))}
                  </div>
                  <div className="min-w-0 md:col-span-6">
                    {field("Address", textInput("addressLine", "Street address"))}
                  </div>
                  <div className="min-w-0 md:col-span-3">
                    {field("Post code", textInput("postcode", ""))}
                  </div>
                  <div className="min-w-0 md:col-span-3">
                    {field(
                      "Airport / supplier (parent)",
                      <select
                        className="input w-full"
                        value={form.parentCode}
                        onChange={(ev) => setForm((f) => ({ ...f, parentCode: ev.target.value }))}
                      >
                        <option value="">NONE</option>
                        <optgroup label="Airports (website short codes)">
                          {websiteAirOptions.map((o) => (
                            <option key={`a-${o.value}`} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Suppliers">
                          {supplierCodes.map((s) => (
                            <option key={s.code} value={s.code}>
                              {s.name} ({s.code})
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    )}
                  </div>
                  <div className="min-w-0 md:col-span-6">
                    {field(
                      "API airport",
                      <select
                        className="input w-full"
                        value={form.airport}
                        onChange={(ev) => setForm((f) => ({ ...f, airport: ev.target.value }))}
                      >
                        <option value="*">NONE</option>
                        {websiteAirOptions.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="min-w-0 md:col-span-3">
                    {field(
                      "Latitude",
                      textInput("latitude", "e.g. 53.4213", { type: "number", step: "any", min: -90, max: 90 })
                    )}
                  </div>
                  <div className="min-w-0 md:col-span-3">
                    {field(
                      "Longitude",
                      textInput("longitude", "e.g. -6.27", { type: "number", step: "any", min: -180, max: 180 })
                    )}
                  </div>
                  <div className="min-w-0 md:col-span-6">
                    {field(
                      "Operator",
                      <select
                        className="input w-full"
                        value={form.operatorId}
                        onChange={(ev) => setForm((f) => ({ ...f, operatorId: ev.target.value }))}
                      >
                        <option value="">NONE</option>
                        {operators.map((op) => (
                          <option key={op._id} value={op._id}>
                            {op.description}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              </div>
            ) : null}

            {step === 1 ? (
              <div className="space-y-3">
                <h4 className="text-base font-semibold text-slate-900">Key information</h4>
                <div className="space-y-2">
                  <ProductLogoField
                    label="Logo (optional)"
                    value={form.logo}
                    onChange={(ev) => setForm((f) => ({ ...f, logo: ev.target.value }))}
                    token={token}
                  />
                  <p className="text-xs text-slate-500">
                    Same as the legacy product form: pick an image file (JPEG, PNG, GIF, or WebP). The server stores the file
                    and saves the filename on the product; you can still type a filename if the image already exists on the
                    server.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {field(
                    "Distance to airport (miles)",
                    textInput("distanceMiles", "0", { type: "number", min: 0, step: "0.1" })
                  )}
                  {field(
                    "Transfer time (minutes)",
                    textInput("transferTime", "0", { type: "number", min: 0, step: 1 })
                  )}
                </div>
                <fieldset>
                  <legend className="mb-2 text-sm font-medium text-slate-700">Product type</legend>
                  <div className="flex flex-wrap gap-3">
                    {[
                      ["meet-and-greet", "Meet & Greet"],
                      ["park-and-ride", "Park & Ride"],
                      ["self-park", "Self park"],
                      ["station", "Station"],
                      ["park-and-stroll", "Park & Stroll"]
                    ].map(([val, lab]) => (
                      <label key={val} className="flex cursor-pointer items-center gap-2 text-sm">
                        <input
                          type="radio"
                          name="parkingType"
                          checked={form.parkingType === val}
                          onChange={() => setForm((f) => ({ ...f, parkingType: val }))}
                        />
                        {lab}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="space-y-3">
                <h4 className="text-base font-semibold text-slate-900">Availability</h4>
                <div className="grid gap-3 sm:grid-cols-3">
                  {field(
                    "Notice period (hours)",
                    textInput("noticePeriod", "0", { type: "number", min: 0, step: 1 })
                  )}
                  {field(
                    "Opening time",
                    <select
                      className="input"
                      value={form.openingTime}
                      onChange={(ev) => setForm((f) => ({ ...f, openingTime: ev.target.value }))}
                    >
                      {SHIFT_TIME_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  )}
                  {field(
                    "Closing time",
                    <select
                      className="input"
                      value={form.closingTime}
                      onChange={(ev) => setForm((f) => ({ ...f, closingTime: ev.target.value }))}
                    >
                      {SHIFT_TIME_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {field("Commission", textInput("commission", "0", { type: "number", min: 0, step: "0.01" }))}
                  {field(
                    "Exclusively for website",
                    <select
                      className="input"
                      value={form.exclusiveWebsiteId}
                      onChange={(ev) => setForm((f) => ({ ...f, exclusiveWebsiteId: ev.target.value }))}
                    >
                      <option value="*">ALL (every website)</option>
                      {[...websites]
                        .sort((a, b) =>
                          String(a.webName || a.domain || a.id).localeCompare(
                            String(b.webName || b.domain || b.id),
                            undefined,
                            { sensitivity: "base" }
                          )
                        )
                        .map((w) => (
                          <option key={w.id} value={String(w.id)}>
                            {(w.webName || w.domain || w.id) + ` (id ${w.id})`}
                          </option>
                        ))}
                    </select>,
                    refsError
                      ? refsError
                      : websites.length === 0
                        ? "No websites returned from the API. Add sites under Websites in admin, or confirm your account can list websites (websites:read)."
                        : "ALL: every site. Otherwise uses this row’s numeric id — it must match the website your public URL resolves to (same id as Add booking → Agent) or that product will not appear for that channel."
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {field("Link pricing to product code", textInput("linkedProductCode", ""))}
                  {field("Adjust linked prices by ±", textInput("linkedPriceAmount", "0", { type: "number", step: "0.01" }))}
                </div>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="space-y-3">
                <h4 className="text-base font-semibold text-slate-900">Information</h4>
                <div className="grid gap-3 md:grid-cols-2">
                  {field("Directions", ta("directions"))}
                  {field("Introduction", ta("introduction"))}
                  {field("Information", ta("information"))}
                  {field("Security measures", ta("securityMeasures"))}
                  {field("Arrival procedures", ta("arrivalProcedures"))}
                  {field("Departure procedures", ta("departureProcedures"))}
                  {field("Disabled facilities", ta("disabledFacilities"))}
                  {field("Transfers", ta("transfers"))}
                </div>
              </div>
            ) : null}

            {step === 4 ? (
              <div className="space-y-3">
                <h4 className="text-base font-semibold text-slate-900">Trusted score elements</h4>
                <p className="text-xs text-slate-500">
                  The price score is also used as the default daily parking rate for this product.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {field("Price score / daily rate (GBP)", textInput("dailyRate", "0", { type: "number", step: "0.01", min: 0 }))}
                  {field("Accessibility score (0–100)", textInput("scoreAccessibility", "0", { type: "number", min: 0, max: 100 }))}
                  {field("Efficiency score (0–100)", textInput("scoreEfficiency", "0", { type: "number", min: 0, max: 100 }))}
                  {field("Security score (0–100)", textInput("scoreSecurity", "0", { type: "number", min: 0, max: 100 }))}
                </div>
              </div>
            ) : null}

            {step === 5 ? (
              <div className="space-y-3">
                <h4 className="text-base font-semibold text-slate-900">Email confirmation</h4>
                {field("Useful information", ta("usefulInformation"))}
                {field("Driver contact number", textInput("driverContact", ""))}
                {field("Parking facility contact", ta("parkingFacilityContact"))}
                {field("What to do when you arrive", ta("whatToDoWhenYouArrive"))}
                {field("What to do when you return", ta("whatToDoWhenYouReturn"))}
                {field("Security information", ta("securityInformation"))}
              </div>
            ) : null}

            {step === 6 ? (
              <div className="space-y-3">
                <h4 className="text-base font-semibold text-slate-900">Capacity</h4>
                <div className="grid gap-3 sm:grid-cols-2">
                  {field(
                    "Product capacity",
                    textInput("capacity", "0", { type: "number", min: 0, step: 1 })
                  )}
                  {field(
                    "Adjust prices by capacity",
                    <select
                      className="input"
                      value={form.adjustPricesByCapacity}
                      onChange={(ev) => setForm((f) => ({ ...f, adjustPricesByCapacity: ev.target.value }))}
                    >
                      {CAPACITY_ADJUST.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {field(
                    "Capacity threshold one (%)",
                    textInput("capacityThresholdOne", "0", { type: "number", min: 0, max: 100, step: 1 })
                  )}
                  {field(
                    "Increase prices by (%) — threshold one",
                    textInput("capacityThresholdOneIncrease", "0", { type: "number", min: 0, max: 100, step: 1 })
                  )}
                  {field(
                    "Capacity threshold two (%)",
                    textInput("capacityThresholdTwo", "0", { type: "number", min: 0, max: 100, step: 1 })
                  )}
                  {field(
                    "Increase prices by (%) — threshold two",
                    textInput("capacityThresholdTwoIncrease", "0", { type: "number", min: 0, max: 100, step: 1 })
                  )}
                </div>
              </div>
            ) : null}

            {step === 7 ? (
              <div className="space-y-3">
                <h4 className="text-base font-semibold text-slate-900">Addons</h4>
                <p className="text-xs text-slate-500">
                  Optional extras customers can add to a booking. Only rows with a name are saved.
                </p>
                {form.addons.map((a, i) => (
                  <div key={i} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-3">
                    <label className="block sm:col-span-1">
                      <span className="mb-1 block text-xs text-slate-600">Name</span>
                      <input
                        className="input"
                        value={a.name}
                        onChange={(ev) => {
                          const next = [...form.addons];
                          next[i] = { ...next[i], name: ev.target.value };
                          setForm((f) => ({ ...f, addons: next }));
                        }}
                      />
                    </label>
                    <label className="block sm:col-span-1">
                      <span className="mb-1 block text-xs text-slate-600">Price (GBP)</span>
                      <input
                        className="input"
                        type="number"
                        min={0}
                        step={0.01}
                        value={a.price}
                        onChange={(ev) => {
                          const next = [...form.addons];
                          next[i] = { ...next[i], price: ev.target.value };
                          setForm((f) => ({ ...f, addons: next }));
                        }}
                      />
                    </label>
                    <label className="block sm:col-span-1">
                      <span className="mb-1 block text-xs text-slate-600">Description</span>
                      <input
                        className="input"
                        value={a.description}
                        onChange={(ev) => {
                          const next = [...form.addons];
                          next[i] = { ...next[i], description: ev.target.value };
                          setForm((f) => ({ ...f, addons: next }));
                        }}
                      />
                    </label>
                  </div>
                ))}
                <button
                  type="button"
                  className="btn-secondary text-sm"
                  onClick={() => setForm((f) => ({ ...f, addons: [...f.addons, { name: "", price: "", description: "" }] }))}
                >
                  Add another addon
                </button>
              </div>
            ) : null}

            {stepErrors.length ? (
              <ul className="mt-4 list-inside list-disc rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="alert">
                {stepErrors.map((msg, i) => (
                  <li key={i}>{msg}</li>
                ))}
              </ul>
            ) : null}
            {submitError ? (
              <p className="mt-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
                {submitError}
              </p>
            ) : null}

            <div className="mt-6 flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-4">
              <button type="button" className="btn-secondary" onClick={onDismiss}>
                Cancel
              </button>
              <div className="flex gap-2">
                {step > 0 ? (
                  <button type="button" className="btn-secondary" onClick={goPrev}>
                    Previous
                  </button>
                ) : null}
                {step < STEPS.length - 1 ? (
                  <button type="button" className="btn-primary" onClick={goNext}>
                    Next
                  </button>
                ) : (
                  <button type="submit" className="btn-primary" disabled={saving}>
                    {saving ? "Saving…" : mode === "edit" ? "Save changes" : "Create product"}
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>
  );

  return variant === "modal" ? <div className={outerClass}>{inner}</div> : inner;
}

export function ProductCreateWizard({ open, token, onClose, onCreated }) {
  if (!open) return null;
  return (
    <ProductFormWizard
      variant="modal"
      mode="create"
      token={token}
      onDismiss={onClose}
      onFinished={() => {
        onCreated?.();
        onClose?.();
      }}
    />
  );
}
