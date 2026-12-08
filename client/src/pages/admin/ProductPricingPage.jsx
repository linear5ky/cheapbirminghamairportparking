import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { DateField } from "../../components/DateField.jsx";
import { Spinner } from "../../components/Spinner.jsx";
import { TableRowActionsMenu } from "../../components/TableRowActionsMenu.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";

const emptyTier = () => ({ name: "", dailyRate: 0, dayRate: 0 });
const emptyBand = () => ({ name: "", dailyRate: 0, dayRate: 0, tiers: [] });
const emptyRange = () => ({
  dateFrom: "",
  dateTo: "",
  monday: "",
  tuesday: "",
  wednesday: "",
  thursday: "",
  friday: "",
  saturday: "",
  sunday: ""
});

/** Legacy `get_weekdays()` order (`reference-app/app/Helpers/custom_helper.php`). */
const RANGE_WEEKDAY_ORDER = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** Bulk "Set all days to this band" reflects when every non-empty day matches (reference `#def`). */
function deriveRangeBulkBandValue(r) {
  if (!r) return "";
  const vals = RANGE_WEEKDAY_ORDER.map((k) => r[k] || "");
  const nonempty = vals.filter(Boolean);
  if (nonempty.length === 0) return "";
  const ref = nonempty[0];
  return vals.every((v) => v === ref || v === "") ? ref : "";
}
/** Legacy `close_out_type_id`: 0 = NONE (new row), 1 = No Arrival/Departure, 2 = Closed Out */
const emptyCloseOut = () => ({ closeOutType: 0, dateFrom: "", dateTo: "" });

function closeOutTypeLabel(t) {
  const n = Number(t);
  if (n === 0) return "NONE";
  if (n === 1) return "No Arrival/Departure";
  if (n === 2) return "Closed Out";
  return "—";
}

const toDateInput = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
};

const toIsoDayStart = (yyyyMmDd) => (yyyyMmDd ? `${yyyyMmDd}T00:00:00.000Z` : "");
const toIsoDayEnd = (yyyyMmDd) => (yyyyMmDd ? `${yyyyMmDd}T23:59:59.999Z` : "");

/** `YYYY-MM-DD` string compare matches calendar order. */
function rangeHasInvalidDateOrder(r) {
  const df = (r?.dateFrom || "").trim();
  const dt = (r?.dateTo || "").trim();
  if (!df || !dt) return false;
  return df > dt;
}

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];
/** Legacy `range.php` DataTables lengthMenu for price bands. */
const BANDS_PAGE_SIZE_OPTIONS = [10, 25, 50, 100, 200, 300, 400, 500];

function parseCsv(text) {
  const lines = text.split(/\r?\n/);
  const rows = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    const out = [];
    let cur = "";
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') {
        inQ = !inQ;
        continue;
      }
      if (!inQ && c === ",") {
        out.push(cur.trim());
        cur = "";
        continue;
      }
      cur += c;
    }
    out.push(cur.trim());
    rows.push(out);
  }
  return rows;
}

function csvEscapeCell(v) {
  const s = String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Mirrors legacy `Products::import_band` tier rows (spreadsheet col: day, rate, change-to). */
function tiersFromBandImportRows(dataRows, bandDailyRate) {
  const tiers = [];
  const drMaster = Number(bandDailyRate) || 0;
  const maxInsertedDayRate = () => {
    let maxN = -Infinity;
    let dayR = 0;
    for (const t of tiers) {
      const n = Number(t.name);
      if (!Number.isFinite(n)) continue;
      if (n > maxN) {
        maxN = n;
        dayR = Number(t.dayRate) || 0;
      }
    }
    return maxN === -Infinity ? 0 : dayR;
  };
  for (const row of dataRows) {
    if (!row.some((c) => c !== "" && c != null)) continue;
    const dayNum = Number(row[0]);
    if (!Number.isFinite(dayNum)) continue;
    const r1 = Number(row[1]) || 0;
    const r2Raw = row[2];
    const r2 = r2Raw !== undefined && r2Raw !== "" ? Number(r2Raw) : 0;
    const r2n = Number.isFinite(r2) ? r2 : 0;
    if (dayNum <= 30) {
      tiers.push({ name: String(dayNum), dailyRate: r1, dayRate: r2n });
    } else {
      const ext = maxInsertedDayRate() + drMaster;
      tiers.push({ name: String(dayNum), dailyRate: ext, dayRate: ext });
    }
  }
  return tiers;
}

/** Tier rows for days 1–50 in legacy band editor (`name` is numeric string). */
function isStandardDaySlot(name) {
  const s = String(name ?? "").trim();
  if (!/^\d+$/.test(s)) return false;
  const n = Number(s);
  return n >= 1 && n <= 50;
}

/** Legacy `range.php` add-band modal: fixed rows for days 1–50. */
const BAND_EDITOR_DAY_COUNT = 50;

/**
 * List "Rate" column: First Day Rate + (day − 1) × Daily Rate (same numeric result as legacy
 * `calculate_rates()` loop: day 1 = first day, then each day += daily increment).
 */
function cumulativeTierListRate(band, dayNum) {
  const F = Number(band.dayRate) || 0;
  const D = Number(band.dailyRate) || 0;
  if (dayNum < 1) return F;
  return F + (dayNum - 1) * D;
}

/** Modify band: legacy fills Rate from `daily_rate` per row; fall back to formula. */
function tierRateDisplayValue(band, dayNum, row) {
  const formula = cumulativeTierListRate(band, dayNum);
  if (band._id && row != null && row.dailyRate !== "" && row.dailyRate != null) {
    const stored = Number(row.dailyRate);
    if (Number.isFinite(stored)) return stored;
  }
  return formula;
}

/** Legacy `calculate_rates()` when adding a band (`band_id` empty): fill tiers 1–50 with ladder. */
function buildStandardTiersFromLadder(band) {
  const rates = [];
  let previous_data_rate = 0;
  const F = Number(band.dayRate);
  const first = Number.isFinite(F) ? F : 0;
  const D = Number(band.dailyRate);
  const dailyInc = Number.isFinite(D) ? D : 0;
  for (let i = 1; i <= BAND_EDITOR_DAY_COUNT; i++) {
    if (i === 1) {
      rates.push({ name: String(i), dailyRate: first, dayRate: first });
      previous_data_rate = first;
    } else {
      const daily_rate_current = previous_data_rate + dailyInc;
      rates.push({ name: String(i), dailyRate: daily_rate_current, dayRate: daily_rate_current });
      previous_data_rate = daily_rate_current;
    }
  }
  return rates;
}

/** Same rules as reference `Products::add_band` (CodeIgniter validation messages). */
function getBandModalValidationErrors(band) {
  const errors = {};
  const name = (band.name || "").trim();
  if (!name) errors.band_name = "Please enter band_name";
  else if (name.length < 2) errors.band_name = "band_name must be 2 char long";

  const dailyRaw = band.dailyRate;
  const dayRaw = band.dayRate;
  const emptyish = (v) => v === "" || v == null || (typeof v === "string" && v.trim() === "");
  if (emptyish(dailyRaw)) errors.band_daily_rate = "Please enter band_daily_rate";
  else if (!Number.isFinite(Number(dailyRaw))) errors.band_daily_rate = "band_daily_rate invalid number";

  if (emptyish(dayRaw)) errors.band_day_rate = "Please enter band_day_rate";
  else if (!Number.isFinite(Number(dayRaw))) errors.band_day_rate = "band_day_rate invalid number";

  return errors;
}

function downloadBandCsv(band) {
  const lines = [["Day", "Rate", "Change To"]];
  for (const t of band.tiers || []) {
    lines.push([t.name ?? "", t.dailyRate ?? 0, t.dayRate ?? 0]);
  }
  const csv = lines.map((r) => r.map(csvEscapeCell).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `band_${(band.name || "export").replace(/[^a-zA-Z0-9\-_]+/g, "_")}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Match legacy `range.php` vertical wizard (no add-ons / capacity here — those are on Edit product). */
const TABS = [
  { id: "bands", label: "Price Bands" },
  { id: "ranges", label: "Ranges" },
  { id: "closeouts", label: "Close Outs" }
];

function usePagedTable(itemsLength, depsKey) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");

  useEffect(() => {
    setPage(1);
  }, [depsKey, search, pageSize, itemsLength]);

  return { page, setPage, pageSize, setPageSize, search, setSearch };
}

function SortTh({ label, active, dir, onClick }) {
  return (
    <th className="px-3 py-2">
      <button type="button" className="inline-flex items-center gap-1 font-medium hover:text-slate-900" onClick={onClick}>
        {label}
        <span className="text-xs text-slate-400">{active ? (dir === "asc" ? "↑" : "↓") : "⇅"}</span>
      </button>
    </th>
  );
}

export const ProductPricingPage = () => {
  const { productId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { token } = useAuth();
  const isManageRangePath = location.pathname.includes("/range");

  const [activeTab, setActiveTab] = useState("bands");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [meta, setMeta] = useState({ code: "", name: "", dailyRate: 0 });
  const [rateBands, setRateBands] = useState([]);
  const [dateRanges, setDateRanges] = useState([]);
  const [closeOuts, setCloseOuts] = useState([]);
  const [addons, setAddons] = useState([]);
  const [commercial, setCommercial] = useState({
    adjustPricesByCapacity: 0,
    capacityThresholdOne: "",
    capacityThresholdTwo: "",
    capacityThresholdOneIncrease: "",
    capacityThresholdTwoIncrease: "",
    linkedOperator: "",
    linkedProductCode: "",
    linkedPriceAmount: 0
  });

  const [bandSort, setBandSort] = useState({ key: "name", dir: "asc" });
  const [rangeSort, setRangeSort] = useState({ key: "from", dir: "desc" });
  const [closeSort, setCloseSort] = useState({ key: "from", dir: "desc" });

  const bandsPager = usePagedTable(rateBands.length, `bands-${rateBands.length}-${activeTab}`);
  const rangesPager = usePagedTable(dateRanges.length, `ranges-${dateRanges.length}-${activeTab}`);
  const closePager = usePagedTable(closeOuts.length, `close-${closeOuts.length}-${activeTab}`);

  const [editBandIdx, setEditBandIdx] = useState(null);
  const [editRangeIdx, setEditRangeIdx] = useState(null);
  const [editCloseIdx, setEditCloseIdx] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importName, setImportName] = useState("");
  const [importDaily, setImportDaily] = useState("");
  const [importFirstDay, setImportFirstDay] = useState("");
  const [importFile, setImportFile] = useState(null);
  const [importErr, setImportErr] = useState("");
  const [importBusy, setImportBusy] = useState(false);
  const [bandModalErrors, setBandModalErrors] = useState({});
  const [rangeModalError, setRangeModalError] = useState("");
  /** Fingerprint of last payload loaded from or saved to the server — used for unsaved-change detection. */
  const [savedFingerprint, setSavedFingerprint] = useState(null);
  const wasLoadingRef = useRef(false);

  const bandOptions = rateBands
    .filter((b) => b._id)
    .map((b) => ({
      value: String(b._id),
      label: b.name || "Unnamed band"
    }));

  const load = useCallback(async () => {
    if (!productId || !token) return;
    setLoading(true);
    setError("");
    try {
      const res = await api.request(`/products/${productId}/pricing`, {}, token);
      const d = res.data;
      setMeta({ code: d.code, name: d.name, dailyRate: d.dailyRate });
      setRateBands(
        (d.rateBands || []).map((b) => ({
          ...b,
          tiers: b.tiers || []
        }))
      );
      setDateRanges(
        (d.dateRanges || []).map((r) => ({
          ...r,
          dateFrom: toDateInput(r.dateFrom),
          dateTo: toDateInput(r.dateTo)
        }))
      );
      setCloseOuts(
        (d.closeOuts || []).map((c) => ({
          ...c,
          dateFrom: toDateInput(c.dateFrom),
          dateTo: toDateInput(c.dateTo)
        }))
      );
      setAddons(d.addons || []);
      setCommercial({
        adjustPricesByCapacity: d.adjustPricesByCapacity ?? 0,
        capacityThresholdOne: d.capacityThresholdOne ?? "",
        capacityThresholdTwo: d.capacityThresholdTwo ?? "",
        capacityThresholdOneIncrease: d.capacityThresholdOneIncrease ?? "",
        capacityThresholdTwoIncrease: d.capacityThresholdTwoIncrease ?? "",
        linkedOperator: d.linkedOperator ? String(d.linkedOperator) : "",
        linkedProductCode: d.linkedProductCode || "",
        linkedPriceAmount: d.linkedPriceAmount ?? 0
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [productId, token]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!TABS.some((t) => t.id === activeTab)) setActiveTab("bands");
  }, [activeTab]);

  const buildPayload = () => ({
    rateBands: rateBands.map((b) => ({
      ...(b._id ? { _id: b._id } : {}),
      name: b.name,
      dailyRate: Number(b.dailyRate) || 0,
      dayRate: Number(b.dayRate) || 0,
      tiers: (b.tiers || []).map((t) => ({
        name: String(t.name ?? "").trim() || "0",
        dailyRate: Number(t.dailyRate) || 0,
        dayRate: Number(t.dayRate) || 0
      }))
    })),
    dateRanges: dateRanges.map((r) => ({
      dateFrom: toIsoDayStart(r.dateFrom),
      dateTo: toIsoDayEnd(r.dateTo),
      monday: r.monday || "",
      tuesday: r.tuesday || "",
      wednesday: r.wednesday || "",
      thursday: r.thursday || "",
      friday: r.friday || "",
      saturday: r.saturday || "",
      sunday: r.sunday || ""
    })),
    closeOuts: closeOuts
      .filter((c) => Number(c.closeOutType) === 1 || Number(c.closeOutType) === 2)
      .map((c) => ({
        closeOutType: Number(c.closeOutType),
        dateFrom: toIsoDayStart(c.dateFrom),
        dateTo: toIsoDayEnd(c.dateTo)
      })),
    addons: addons.map((a) => ({
      name: a.name,
      price: Number(a.price) || 0,
      description: a.description || "",
      active: Boolean(a.active)
    })),
    adjustPricesByCapacity: Number(commercial.adjustPricesByCapacity) || 0,
    capacityThresholdOne:
      commercial.capacityThresholdOne === "" || commercial.capacityThresholdOne == null
        ? null
        : Number(commercial.capacityThresholdOne),
    capacityThresholdTwo:
      commercial.capacityThresholdTwo === "" || commercial.capacityThresholdTwo == null
        ? null
        : Number(commercial.capacityThresholdTwo),
    capacityThresholdOneIncrease:
      commercial.capacityThresholdOneIncrease === "" || commercial.capacityThresholdOneIncrease == null
        ? null
        : Number(commercial.capacityThresholdOneIncrease),
    capacityThresholdTwoIncrease:
      commercial.capacityThresholdTwoIncrease === "" || commercial.capacityThresholdTwoIncrease == null
        ? null
        : Number(commercial.capacityThresholdTwoIncrease),
    linkedOperator: commercial.linkedOperator || null,
    linkedProductCode: (commercial.linkedProductCode || "").trim(),
    linkedPriceAmount: Number(commercial.linkedPriceAmount) || 0
  });

  const currentFingerprint = useMemo(
    () => JSON.stringify(buildPayload()),
    [rateBands, dateRanges, closeOuts, addons, commercial]
  );

  useEffect(() => {
    if (wasLoadingRef.current && !loading) {
      setSavedFingerprint(currentFingerprint);
    }
    wasLoadingRef.current = loading;
  }, [loading, currentFingerprint]);

  const dirty = savedFingerprint != null && currentFingerprint !== savedFingerprint;

  const confirmLeaveIfDirty = () => {
    if (!dirty) return true;
    return window.confirm("You have unsaved pricing changes. Leave without saving?");
  };

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (ev) => {
      ev.preventDefault();
      ev.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const save = async (e) => {
    e?.preventDefault?.();
    setSaving(true);
    setError("");
    setSuccess("");
    const missingDateRows = [];
    const badOrderRows = [];
    for (let i = 0; i < dateRanges.length; i++) {
      const r = dateRanges[i];
      const df = (r.dateFrom || "").trim();
      const dt = (r.dateTo || "").trim();
      if (!df || !dt) missingDateRows.push(i + 1);
      else if (df > dt) badOrderRows.push(i + 1);
    }
    if (missingDateRows.length) {
      setActiveTab("ranges");
      setEditRangeIdx(missingDateRows[0] - 1);
      setError(
        `Range row(s) ${missingDateRows.join(", ")}: set both From and To dates, or remove the row, then click Save changes.`
      );
      setSaving(false);
      return;
    }
    if (badOrderRows.length) {
      setActiveTab("ranges");
      setEditRangeIdx(badOrderRows[0] - 1);
      setError(
        `Range row(s) ${badOrderRows.join(", ")}: From must be the first day of the range and To the last day (From ≤ To). Example: From 2024-07-01, To 2024-09-30 — not September first and July last.`
      );
      setSaving(false);
      return;
    }
    for (let i = 0; i < rateBands.length; i++) {
      const verr = getBandModalValidationErrors(rateBands[i]);
      const keys = Object.keys(verr);
      if (keys.length) {
        setActiveTab("bands");
        setBandModalErrors(verr);
        setEditBandIdx(i);
        setError(keys.map((k) => verr[k]).join(" "));
        setSaving(false);
        return;
      }
    }
    for (let i = 0; i < closeOuts.length; i++) {
      const c = closeOuts[i];
      if (Number(c.closeOutType) === 0 && (c.dateFrom || c.dateTo)) {
        setActiveTab("closeouts");
        setEditCloseIdx(i);
        setError('Select a type of close out (not NONE) when From/To dates are set.');
        setSaving(false);
        return;
      }
    }
    try {
      await api.request(
        `/products/${productId}/pricing`,
        { method: "PUT", body: JSON.stringify(buildPayload()) },
        token
      );
      setSuccess("Saved.");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const bandLabelLookup = useMemo(() => {
    const m = {};
    for (const o of bandOptions) m[o.value] = o.label;
    return m;
  }, [bandOptions]);

  const rangeWeekdaySummary = (r) => {
    const parts = [];
    for (const d of RANGE_WEEKDAY_ORDER) {
      const v = r[d];
      if (v) {
        const abbr = d.charAt(0).toUpperCase() + d.slice(1, 3);
        parts.push(`${abbr}:${bandLabelLookup[v] || v}`);
      }
    }
    if (!parts.length) return "—";
    const s = parts.join(", ");
    return s.length > 48 ? `${s.slice(0, 45)}…` : s;
  };

  const filterSearch = (rows, q, toText) => {
    if (!q.trim()) return rows.map((item, i) => ({ item, i }));
    const qq = q.trim().toLowerCase();
    const out = [];
    rows.forEach((item, i) => {
      if (toText(item).toLowerCase().includes(qq)) out.push({ item, i });
    });
    return out;
  };

  const sortRows = (indexed, key, dir, getVal) => {
    const mul = dir === "asc" ? 1 : -1;
    return [...indexed].sort((a, b) => {
      const va = getVal(a.item);
      const vb = getVal(b.item);
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * mul;
      return String(va).localeCompare(String(vb), undefined, { numeric: true }) * mul;
    });
  };

  const paginate = (indexed, page, pageSize) => {
    const total = indexed.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize) || 1);
    const p = Math.min(Math.max(1, page), totalPages);
    const slice = indexed.slice((p - 1) * pageSize, p * pageSize);
    return { slice, total, totalPages, page: p };
  };

  const bandsIndexed = useMemo(() => {
    let rows = filterSearch(rateBands, bandsPager.search, (b) =>
      [b.name, String(b.dailyRate), String(b.dayRate), String(b._id || "")].join(" ")
    );
    rows = sortRows(rows, bandSort.key, bandSort.dir, (b) => {
      if (bandSort.key === "daily") return Number(b.dailyRate) || 0;
      if (bandSort.key === "day") return Number(b.dayRate) || 0;
      return (b.name || "").toLowerCase();
    });
    return paginate(rows, bandsPager.page, bandsPager.pageSize);
  }, [rateBands, bandsPager.search, bandsPager.page, bandsPager.pageSize, bandSort]);

  const rangesIndexed = useMemo(() => {
    let rows = filterSearch(dateRanges, rangesPager.search, (r) =>
      [r.dateFrom, r.dateTo, rangeWeekdaySummary(r)].join(" ")
    );
    rows = sortRows(rows, rangeSort.key, rangeSort.dir, (r) => {
      if (rangeSort.key === "to") return r.dateTo || "";
      return r.dateFrom || "";
    });
    return paginate(rows, rangesPager.page, rangesPager.pageSize);
  }, [dateRanges, rangesPager.search, rangesPager.page, rangesPager.pageSize, rangeSort, bandLabelLookup]);

  const closeIndexed = useMemo(() => {
    let rows = filterSearch(closeOuts, closePager.search, (c) =>
      [String(c.closeOutType), c.dateFrom, c.dateTo].join(" ")
    );
    rows = sortRows(rows, closeSort.key, closeSort.dir, (c) => {
      if (closeSort.key === "type") return Number(c.closeOutType) || 0;
      if (closeSort.key === "to") return c.dateTo || "";
      return c.dateFrom || "";
    });
    return paginate(rows, closePager.page, closePager.pageSize);
  }, [closeOuts, closePager.search, closePager.page, closePager.pageSize, closeSort]);

  const toggleBandSort = (key) => {
    setBandSort((s) => ({
      key,
      dir: s.key === key && s.dir === "asc" ? "desc" : "asc"
    }));
  };

  const patchBandDayChange = useCallback((bandIdx, dayNum, value) => {
    setRateBands((prev) => {
      const next = [...prev];
      const band = { ...next[bandIdx] };
      const oldTiers = band.tiers || [];
      const extra = oldTiers.filter((t) => !isStandardDaySlot(t.name));
      const rates = [];
      for (let d = 1; d <= BAND_EDITOR_DAY_COUNT; d++) {
        const listRate = cumulativeTierListRate(band, d);
        const existing = oldTiers.find((t) => isStandardDaySlot(t.name) && Number(t.name) === d);
        const defaultDayR = listRate;
        const hadStored =
          existing != null && existing.dayRate !== "" && existing.dayRate != null && Number.isFinite(Number(existing.dayRate));
        let dayR = hadStored ? Number(existing.dayRate) || 0 : defaultDayR;
        if (d === dayNum) dayR = Number(value) || 0;
        rates.push({ name: String(d), dailyRate: listRate, dayRate: dayR });
      }
      next[bandIdx] = { ...band, tiers: [...rates, ...extra] };
      return next;
    });
  }, []);

  /** Reference `range.php`: `calculate_rates()` only when adding (`band_id` not set); focusout on master rates. */
  const applyNewBandRateLadder = useCallback((bandIdx) => {
    setRateBands((prev) => {
      const band = prev[bandIdx];
      if (!band || band._id) return prev;
      const extra = (band.tiers || []).filter((t) => !isStandardDaySlot(t.name));
      const newStandard = buildStandardTiersFromLadder(band);
      const next = [...prev];
      next[bandIdx] = { ...band, tiers: [...newStandard, ...extra] };
      return next;
    });
  }, []);

  const applyBandImport = async () => {
    setImportErr("");
    const verr = getBandModalValidationErrors({
      name: importName,
      dailyRate: importDaily,
      dayRate: importFirstDay
    });
    const verrMsgs = [verr.band_name, verr.band_daily_rate, verr.band_day_rate].filter(Boolean);
    if (verrMsgs.length) {
      setImportErr(verrMsgs.join("\n"));
      return;
    }
    const name = importName.trim();
    if (!importFile) {
      setImportErr("Choose an import file (.csv).");
      return;
    }
    const lower = importFile.name.toLowerCase();
    if (!lower.endsWith(".csv")) {
      setImportErr("Use a .csv file (use the download template or export from Excel as CSV).");
      return;
    }
    setImportBusy(true);
    try {
      const text = await importFile.text();
      const table = parseCsv(text);
      if (!table.length) {
        setImportErr("File is empty.");
        return;
      }
      let start = 0;
      if (table[0][0] && /^day$/i.test(String(table[0][0]).trim())) start = 1;
      const dataRows = table.slice(start);
      const tiers = tiersFromBandImportRows(dataRows, dr);
      const idx = rateBands.findIndex((b) => (b.name || "").trim() === name);
      if (idx >= 0) {
        const next = [...rateBands];
        next[idx] = { ...next[idx], name, dailyRate: dr, dayRate: fr, tiers };
        setRateBands(next);
      } else {
        setRateBands([...rateBands, { ...emptyBand(), name, dailyRate: dr, dayRate: fr, tiers }]);
      }
      setImportOpen(false);
      setImportName("");
      setImportDaily("");
      setImportFirstDay("");
      setImportFile(null);
      setSuccess("Imported from file. Click Save changes to persist.");
    } catch {
      setImportErr("Could not read that file.");
    } finally {
      setImportBusy(false);
    }
  };

  if (loading) {
    return <Spinner label="Loading pricing..." />;
  }

  const PaginationBar = ({ pager, indexed, pageSizeOptions = PAGE_SIZE_OPTIONS }) => (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-3 py-2 text-sm text-slate-600">
      <div className="flex flex-wrap items-center gap-2">
        <span>Show</span>
        <select
          className="input py-1 text-sm"
          value={pager.pageSize}
          onChange={(e) => pager.setPageSize(Number(e.target.value))}
        >
          {pageSizeOptions.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <span>entries</span>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <span className="text-slate-600">
          {indexed.total === 0 ? (
            "0 entries"
          ) : (
            <>
              Showing {(indexed.page - 1) * pager.pageSize + 1}–
              {Math.min(indexed.page * pager.pageSize, indexed.total)} of {indexed.total}
            </>
          )}
        </span>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            className="btn-secondary text-xs py-1"
            disabled={indexed.page <= 1}
            onClick={() => pager.setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <button
            type="button"
            className="btn-secondary text-xs py-1"
            disabled={indexed.page >= indexed.totalPages}
            onClick={() => pager.setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <nav className="text-sm text-slate-500" aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link
              to="/admin/dashboard"
              className="text-brand-800 hover:underline"
              onClick={(e) => {
                if (!confirmLeaveIfDirty()) e.preventDefault();
              }}
            >
              Home
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link
              to="/admin/products"
              className="text-brand-800 hover:underline"
              onClick={(e) => {
                if (!confirmLeaveIfDirty()) e.preventDefault();
              }}
            >
              Products
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li className="font-medium text-slate-800">Manage range</li>
        </ol>
      </nav>

      <div className="flex flex-row items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold text-slate-900">
            {isManageRangePath ? "Manage range" : "Pricing"} — {meta.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {meta.code} · Base daily rate GBP {Number(meta.dailyRate || 0).toFixed(2)}
          </p>
        </div>
        <Link
          to="/admin/products"
          className="shrink-0 whitespace-nowrap pt-1 text-sm font-medium text-brand-800 hover:underline"
          onClick={(e) => {
            if (!confirmLeaveIfDirty()) e.preventDefault();
          }}
        >
          ← Products
        </Link>
      </div>

      {error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" role="status">
          {success}
        </p>
      ) : null}
      {dirty ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950" role="status">
          You have unsaved changes. Click <strong>Save changes</strong> at the bottom before leaving this page.
        </p>
      ) : null}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <aside className="lg:z-10 lg:w-52 lg:shrink-0 lg:self-start lg:sticky lg:top-[4.75rem]">
          <nav className="card space-y-0.5 p-2" aria-label="Manage range sections">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition ${
                  activeTab === t.id
                    ? "bg-brand-100 text-brand-900 border-l-4 border-brand-600 pl-2"
                    : "text-slate-600 hover:bg-slate-50 border-l-4 border-transparent pl-2"
                }`}
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-md text-xs ${
                    activeTab === t.id ? "bg-brand-600 text-white" : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {t.id === "bands" ? "B" : t.id === "ranges" ? "R" : "C"}
                </span>
                {t.label}
              </button>
            ))}
          </nav>
        </aside>

        <div className="min-w-0 flex-1 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save(e);
            }}
            className="space-y-4"
          >
            {activeTab === "bands" ? (
              <section className="card overflow-hidden p-0">
                <div className="border-b border-slate-100 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold text-slate-900">Price Bands</span>
                    <span className="text-slate-400">:</span>
                    <button
                      type="button"
                      className="font-medium text-brand-800 hover:underline"
                      onClick={() => {
                        setBandModalErrors({});
                        setRateBands([...rateBands, emptyBand()]);
                        setEditBandIdx(rateBands.length);
                      }}
                    >
                      Add New
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      className="font-medium text-brand-800 hover:underline"
                      onClick={() => {
                        setImportErr("");
                        setImportOpen(true);
                      }}
                    >
                      Import
                    </button>
                  </div>
                </div>
                <div className="border-b border-sky-100 bg-sky-50 px-4 py-3 text-sm text-sky-950">
                  <ul className="list-inside list-disc space-y-1">
                    <li>Create bands of prices to be assigned to ranges.</li>
                    <li>
                      Each band requires a daily rate and a first day price. Specific lengths of stay can have prices
                      assigned after which the daily rate will resume.
                    </li>
                    <li>Bands can be assigned to any range.</li>
                  </ul>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
                  <span className="text-sm text-slate-500" />
                  <label className="flex items-center gap-2 text-sm text-slate-600">
                    Search:
                    <input
                      className="input py-1 text-sm w-44 sm:w-56"
                      value={bandsPager.search}
                      onChange={(e) => bandsPager.setSearch(e.target.value)}
                      placeholder="Name, rates…"
                    />
                  </label>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
                      <tr>
                        <SortTh
                          label="Name"
                          active={bandSort.key === "name"}
                          dir={bandSort.dir}
                          onClick={() => toggleBandSort("name")}
                        />
                        <SortTh
                          label="Daily Rate"
                          active={bandSort.key === "daily"}
                          dir={bandSort.dir}
                          onClick={() => toggleBandSort("daily")}
                        />
                        <SortTh
                          label="First Day Rate"
                          active={bandSort.key === "day"}
                          dir={bandSort.dir}
                          onClick={() => toggleBandSort("day")}
                        />
                        <th className="px-3 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bandsIndexed.slice.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-3 py-8 text-center text-slate-500">
                            No price bands. Use Add New.
                          </td>
                        </tr>
                      ) : (
                        bandsIndexed.slice.map(({ item: b, i: bi }) => (
                          <tr key={bi} className="border-t border-slate-100">
                            <td className="px-3 py-2 font-medium text-slate-900">{b.name || "—"}</td>
                            <td className="px-3 py-2 tabular-nums">{Number(b.dailyRate || 0).toFixed(2)}</td>
                            <td className="px-3 py-2 tabular-nums">{Number(b.dayRate || 0).toFixed(2)}</td>
                            <td className="px-3 py-2 text-right">
                              <TableRowActionsMenu
                                variant="compact"
                                align="right"
                                items={[
                                  {
                                    label: "Edit",
                                    onClick: () => {
                                      setBandModalErrors({});
                                      setEditBandIdx(bi);
                                    }
                                  },
                                  {
                                    label: "Download",
                                    onClick: () => downloadBandCsv(b)
                                  },
                                  { type: "divider" },
                                  {
                                    label: "Delete",
                                    danger: true,
                                    onClick: () =>
                                      setDeleteConfirm({
                                        type: "band",
                                        index: bi,
                                        label: b.name || "this band"
                                      })
                                  }
                                ]}
                              />
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationBar pager={bandsPager} indexed={bandsIndexed} pageSizeOptions={BANDS_PAGE_SIZE_OPTIONS} />
              </section>
            ) : null}

            {activeTab === "ranges" ? (
              <section className="card overflow-hidden p-0">
                <div className="border-b border-slate-100 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold text-slate-900">Ranges</span>
                    <span className="text-slate-400">:</span>
                    <button
                      type="button"
                      className="font-medium text-brand-800 hover:underline"
                      onClick={() => {
                        setRangeModalError("");
                        setDateRanges([...dateRanges, emptyRange()]);
                        setEditRangeIdx(dateRanges.length);
                      }}
                    >
                      Add New
                    </button>
                  </div>
                </div>
                <div className="border-b border-sky-100 bg-sky-50 px-4 py-3 text-sm text-sky-950">
                  <ul className="list-inside list-disc space-y-1">
                    <li>Date ranges pick which price band applies per weekday.</li>
                    <li>Add a wide default range covering all dates if you need a fallback when nothing else matches.</li>
                    <li>
                      <strong>Save changes</strong> at the bottom of the page stores ranges in the database — the range
                      pop-up only updates this screen until then.
                    </li>
                  </ul>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 border-b border-slate-100 px-3 py-2">
                  <label className="flex items-center gap-2 text-sm text-slate-600">
                    Search:
                    <input
                      className="input py-1 text-sm w-44 sm:w-56"
                      value={rangesPager.search}
                      onChange={(e) => rangesPager.setSearch(e.target.value)}
                      placeholder="Dates, weekdays…"
                    />
                  </label>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
                      <tr>
                        <SortTh
                          label="From"
                          active={rangeSort.key === "from"}
                          dir={rangeSort.dir}
                          onClick={() =>
                            setRangeSort((s) => ({
                              key: "from",
                              dir: s.key === "from" && s.dir === "asc" ? "desc" : "asc"
                            }))
                          }
                        />
                        <SortTh
                          label="To"
                          active={rangeSort.key === "to"}
                          dir={rangeSort.dir}
                          onClick={() =>
                            setRangeSort((s) => ({
                              key: "to",
                              dir: s.key === "to" && s.dir === "asc" ? "desc" : "asc"
                            }))
                          }
                        />
                        <th className="px-3 py-2">Weekday bands</th>
                        <th className="px-3 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rangesIndexed.slice.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-3 py-8 text-center text-slate-500">
                            No ranges. Use Add New.
                          </td>
                        </tr>
                      ) : (
                        rangesIndexed.slice.map(({ item: r, i: ri }) => (
                          <tr
                            key={ri}
                            className={`border-t border-slate-100 ${
                              rangeHasInvalidDateOrder(r) ? "bg-rose-50/90 ring-1 ring-inset ring-rose-200" : ""
                            }`}
                          >
                            <td className="px-3 py-2 whitespace-nowrap">{r.dateFrom || "—"}</td>
                            <td className="px-3 py-2 whitespace-nowrap">{r.dateTo || "—"}</td>
                            <td className="max-w-md px-3 py-2 text-xs text-slate-600" title={rangeWeekdaySummary(r)}>
                              {rangeWeekdaySummary(r)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <TableRowActionsMenu
                                variant="compact"
                                align="right"
                                items={[
                                  {
                                    label: "Edit",
                                    onClick: () => {
                                      setRangeModalError("");
                                      setEditRangeIdx(ri);
                                    }
                                  },
                                  { type: "divider" },
                                  {
                                    label: "Delete",
                                    danger: true,
                                    onClick: () =>
                                      setDeleteConfirm({
                                        type: "range",
                                        index: ri,
                                        label: `${r.dateFrom} → ${r.dateTo}`
                                      })
                                  }
                                ]}
                              />
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationBar pager={rangesPager} indexed={rangesIndexed} />
              </section>
            ) : null}

            {activeTab === "closeouts" ? (
              <section className="card overflow-hidden p-0">
                <div className="border-b border-slate-100 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold text-slate-900">Close Outs</span>
                    <span className="text-slate-400">:</span>
                    <button
                      type="button"
                      className="font-medium text-brand-800 hover:underline"
                      onClick={() => {
                        setCloseOuts([...closeOuts, emptyCloseOut()]);
                        setEditCloseIdx(closeOuts.length);
                      }}
                    >
                      Add New
                    </button>
                  </div>
                </div>
                <div className="border-b border-sky-100 bg-sky-50 px-4 py-3 text-sm text-sky-950">
                  <ul className="list-inside list-disc space-y-1">
                    <li>Create closeouts for days when cars cannot be accommodated.</li>
                    <li>
                      A &quot;Closed Out&quot; type means a car cannot stay during this time regardless of when it
                      arrives or departs.
                    </li>
                    <li>
                      A &quot;No arrival/departure&quot; means a car cannot enter or leave the car park during these
                      dates but can arrive before and depart after.
                    </li>
                  </ul>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 border-b border-slate-100 px-3 py-2">
                  <label className="flex items-center gap-2 text-sm text-slate-600">
                    Search:
                    <input
                      className="input py-1 text-sm w-44 sm:w-56"
                      value={closePager.search}
                      onChange={(e) => closePager.setSearch(e.target.value)}
                    />
                  </label>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
                      <tr>
                        <SortTh
                          label="Type"
                          active={closeSort.key === "type"}
                          dir={closeSort.dir}
                          onClick={() =>
                            setCloseSort((s) => ({
                              key: "type",
                              dir: s.key === "type" && s.dir === "asc" ? "desc" : "asc"
                            }))
                          }
                        />
                        <SortTh
                          label="From"
                          active={closeSort.key === "from"}
                          dir={closeSort.dir}
                          onClick={() =>
                            setCloseSort((s) => ({
                              key: "from",
                              dir: s.key === "from" && s.dir === "asc" ? "desc" : "asc"
                            }))
                          }
                        />
                        <SortTh
                          label="To"
                          active={closeSort.key === "to"}
                          dir={closeSort.dir}
                          onClick={() =>
                            setCloseSort((s) => ({
                              key: "to",
                              dir: s.key === "to" && s.dir === "asc" ? "desc" : "asc"
                            }))
                          }
                        />
                        <th className="px-3 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {closeIndexed.slice.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-3 py-8 text-center text-slate-500">
                            No close outs.
                          </td>
                        </tr>
                      ) : (
                        closeIndexed.slice.map(({ item: c, i: ci }) => (
                          <tr key={ci} className="border-t border-slate-100">
                            <td className="px-3 py-2">{closeOutTypeLabel(c.closeOutType)}</td>
                            <td className="px-3 py-2 whitespace-nowrap">{c.dateFrom || "—"}</td>
                            <td className="px-3 py-2 whitespace-nowrap">{c.dateTo || "—"}</td>
                            <td className="px-3 py-2 text-right">
                              <TableRowActionsMenu
                                variant="compact"
                                align="right"
                                items={[
                                  { label: "Edit", onClick: () => setEditCloseIdx(ci) },
                                  { type: "divider" },
                                  {
                                    label: "Delete",
                                    danger: true,
                                    onClick: () =>
                                      setDeleteConfirm({
                                        type: "closeout",
                                        index: ci,
                                        label: `${c.dateFrom} → ${c.dateTo}`
                                      })
                                  }
                                ]}
                              />
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationBar pager={closePager} indexed={closeIndexed} />
              </section>
            ) : null}

            <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  if (!confirmLeaveIfDirty()) return;
                  navigate("/admin/products");
                }}
              >
                Cancel
              </button>
              <span className="text-xs text-slate-500">
                Bands, ranges, and close-outs are kept only after <strong>Save changes</strong>.
              </span>
            </div>
          </form>
        </div>
      </div>

      {importOpen ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card w-full max-w-md space-y-4">
            <h3 className="text-lg font-semibold text-slate-900">Import Band</h3>
            <p className="text-sm text-slate-600">
              Enter the band name and base rates, then choose a CSV with columns{" "}
              <span className="font-medium">Day, Rate, Change To</span> (header row optional). Save changes on the page
              afterward to keep them.
            </p>
            <label className="block">
              <span className="mb-1 block text-xs text-slate-600">name</span>
              <input
                className="input"
                value={importName}
                onChange={(e) => setImportName(e.target.value)}
                autoComplete="off"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-slate-600">Daily Rate</span>
              <input
                className="input"
                type="number"
                min={0}
                step={0.01}
                value={importDaily}
                onChange={(e) => setImportDaily(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-slate-600">First Day Rate</span>
              <input
                className="input"
                type="number"
                min={0}
                step={0.01}
                value={importFirstDay}
                onChange={(e) => setImportFirstDay(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-slate-600">Import file</span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="block w-full text-sm text-slate-600 file:mr-2 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm"
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              />
            </label>
            {importErr ? (
              <p className="whitespace-pre-line text-sm text-rose-600" role="alert">
                {importErr}
              </p>
            ) : null}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                className="btn-secondary"
                disabled={importBusy}
                onClick={() => {
                  setImportOpen(false);
                  setImportErr("");
                }}
              >
                Cancel
              </button>
              <button type="button" className="btn-primary" disabled={importBusy} onClick={() => applyBandImport()}>
                {importBusy ? "Reading…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {editBandIdx != null && rateBands[editBandIdx] ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden p-0 shadow-lg">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <h3 className="text-lg font-semibold text-slate-900">
                {rateBands[editBandIdx]._id ? "Modify Band" : "Add Band"}
              </h3>
              <button
                type="button"
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                aria-label="Close"
                onClick={() => {
                  setBandModalErrors({});
                  setEditBandIdx(null);
                }}
              >
                <span className="text-xl leading-none" aria-hidden>
                  ×
                </span>
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-600">name</span>
                  <input
                    className={`input ${bandModalErrors.band_name ? "border-rose-500 ring-1 ring-rose-500" : ""}`}
                    aria-invalid={Boolean(bandModalErrors.band_name)}
                    value={rateBands[editBandIdx].name}
                    onChange={(e) => {
                      setBandModalErrors((prev) => {
                        const n = { ...prev };
                        delete n.band_name;
                        return n;
                      });
                      const next = [...rateBands];
                      next[editBandIdx] = { ...next[editBandIdx], name: e.target.value };
                      setRateBands(next);
                    }}
                  />
                  {bandModalErrors.band_name ? (
                    <p className="mt-1 text-sm text-rose-600">{bandModalErrors.band_name}</p>
                  ) : null}
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-600">Daily Rate</span>
                  <input
                    className={`input ${bandModalErrors.band_daily_rate ? "border-rose-500 ring-1 ring-rose-500" : ""}`}
                    type="number"
                    min={0}
                    step={0.01}
                    aria-invalid={Boolean(bandModalErrors.band_daily_rate)}
                    value={rateBands[editBandIdx].dailyRate}
                    onChange={(e) => {
                      setBandModalErrors((prev) => {
                        const n = { ...prev };
                        delete n.band_daily_rate;
                        return n;
                      });
                      const next = [...rateBands];
                      next[editBandIdx] = { ...next[editBandIdx], dailyRate: e.target.value };
                      setRateBands(next);
                    }}
                    onBlur={() => {
                      if (!rateBands[editBandIdx]._id) applyNewBandRateLadder(editBandIdx);
                    }}
                  />
                  {bandModalErrors.band_daily_rate ? (
                    <p className="mt-1 text-sm text-rose-600">{bandModalErrors.band_daily_rate}</p>
                  ) : null}
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-600">First Day Rate</span>
                  <input
                    className={`input ${bandModalErrors.band_day_rate ? "border-rose-500 ring-1 ring-rose-500" : ""}`}
                    type="number"
                    min={0}
                    step={0.01}
                    aria-invalid={Boolean(bandModalErrors.band_day_rate)}
                    value={rateBands[editBandIdx].dayRate}
                    onChange={(e) => {
                      setBandModalErrors((prev) => {
                        const n = { ...prev };
                        delete n.band_day_rate;
                        return n;
                      });
                      const next = [...rateBands];
                      next[editBandIdx] = { ...next[editBandIdx], dayRate: e.target.value };
                      setRateBands(next);
                    }}
                    onBlur={() => {
                      if (!rateBands[editBandIdx]._id) applyNewBandRateLadder(editBandIdx);
                    }}
                  />
                  {bandModalErrors.band_day_rate ? (
                    <p className="mt-1 text-sm text-rose-600">{bandModalErrors.band_day_rate}</p>
                  ) : null}
                </label>
              </div>
              <div
                className="mt-4 overflow-y-auto overflow-x-hidden rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-3"
                style={{ maxHeight: "min(500px, 55vh)" }}
              >
                {Array.from({ length: BAND_EDITOR_DAY_COUNT }, (_, i) => i + 1).map((dayNum) => {
                  const band = rateBands[editBandIdx];
                  const tiers = band.tiers || [];
                  const row = tiers.find((t) => isStandardDaySlot(t.name) && Number(t.name) === dayNum);
                  const listRate = cumulativeTierListRate(band, dayNum);
                  const rateDisplay = tierRateDisplayValue(band, dayNum, row);
                  const changeTo =
                    row != null && row.dayRate !== "" && row.dayRate != null
                      ? Number(row.dayRate) || 0
                      : listRate;
                  return (
                    <div
                      key={dayNum}
                      className="mb-3 grid grid-cols-1 gap-2 border-b border-slate-200/80 pb-3 last:mb-0 last:border-b-0 last:pb-0 sm:grid-cols-3 sm:gap-3"
                    >
                      <label className="block">
                        <span className="mb-1 block text-xs text-slate-600">Name</span>
                        <input
                          type="text"
                          className="input cursor-not-allowed bg-slate-100 text-slate-600"
                          disabled
                          readOnly
                          value={`${dayNum} Day`}
                          aria-label={`${dayNum} Day`}
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-xs text-slate-600">Rate</span>
                        <input
                          type="text"
                          className="input cursor-not-allowed bg-slate-100 text-slate-600"
                          disabled
                          readOnly
                          value={rateDisplay.toFixed(2)}
                          title="First Day Rate + (day − 1) × Daily Rate. When editing an existing band, this shows the stored rate for each day."
                          aria-label={`Rate ${rateDisplay.toFixed(2)}`}
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-xs text-slate-600">Change To</span>
                        <input
                          className="input bg-white"
                          type="number"
                          min={0}
                          step={0.01}
                          value={changeTo}
                          onChange={(e) => patchBandDayChange(editBandIdx, dayNum, e.target.value)}
                          title="Override price for this stay length (day rate)."
                        />
                      </label>
                    </div>
                  );
                })}
              </div>
              {(rateBands[editBandIdx].tiers || []).some((t) => !isStandardDaySlot(t.name)) ? (
                <p className="mt-3 text-xs text-amber-800">
                  This band also has extra tier rows (outside days 1–{BAND_EDITOR_DAY_COUNT}, e.g. minimum-stay
                  &quot;N+&quot;). They are kept when you save; edit them via Import or API if needed.
                </p>
              ) : null}
            </div>
            <div className="flex justify-end border-t border-slate-200 px-4 py-3">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  const band = rateBands[editBandIdx];
                  const err = getBandModalValidationErrors(band);
                  if (Object.keys(err).length) {
                    setBandModalErrors(err);
                    return;
                  }
                  if (!band._id) {
                    const oldTiers = band.tiers || [];
                    const hasAnyStandard = oldTiers.some((t) => isStandardDaySlot(t.name));
                    if (!hasAnyStandard) {
                      const extra = oldTiers.filter((t) => !isStandardDaySlot(t.name));
                      const newStandard = buildStandardTiersFromLadder(band);
                      setRateBands((prev) => {
                        const next = [...prev];
                        const b = prev[editBandIdx];
                        next[editBandIdx] = { ...b, tiers: [...newStandard, ...extra] };
                        return next;
                      });
                    }
                  }
                  setBandModalErrors({});
                  setEditBandIdx(null);
                }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {editRangeIdx != null && dateRanges[editRangeIdx] ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden p-0 shadow-lg">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <h3 className="text-lg font-semibold text-slate-900">
                {dateRanges[editRangeIdx]._id ? "Modify Range" : "Add Range"}
              </h3>
              <button
                type="button"
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                aria-label="Close"
                onClick={() => {
                  setRangeModalError("");
                  setEditRangeIdx(null);
                }}
              >
                <span className="text-xl leading-none" aria-hidden>
                  ×
                </span>
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-600">From</span>
                  <DateField
                    value={dateRanges[editRangeIdx].dateFrom}
                    onChange={(v) => {
                      setRangeModalError("");
                      const next = [...dateRanges];
                      next[editRangeIdx] = { ...next[editRangeIdx], dateFrom: v };
                      setDateRanges(next);
                    }}
                    placeholder="From"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-600">To</span>
                  <DateField
                    value={dateRanges[editRangeIdx].dateTo}
                    onChange={(v) => {
                      setRangeModalError("");
                      const next = [...dateRanges];
                      next[editRangeIdx] = { ...next[editRangeIdx], dateTo: v };
                      setDateRanges(next);
                    }}
                    placeholder="To"
                  />
                </label>
              </div>
              {rateBands.some((b) => !b._id) ? (
                <p className="mt-3 text-xs text-amber-700">
                  New price bands can be picked here after you click Save changes.
                </p>
              ) : null}
              {dateRanges[editRangeIdx]._id ? null : (
                <label className="mt-4 block">
                  <span className="mb-1 block text-xs text-slate-600">Set all days to this band</span>
                  <select
                    className="input w-full text-sm"
                    value={deriveRangeBulkBandValue(dateRanges[editRangeIdx])}
                    onChange={(e) => {
                      const v = e.target.value;
                      const next = [...dateRanges];
                      const patch = { ...next[editRangeIdx] };
                      for (const day of RANGE_WEEKDAY_ORDER) patch[day] = v;
                      next[editRangeIdx] = patch;
                      setDateRanges(next);
                    }}
                  >
                    <option value="">NONE</option>
                    {bandOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="mt-4 space-y-3">
                {RANGE_WEEKDAY_ORDER.map((day) => (
                  <label key={day} className="block">
                    <span className="mb-1 block text-xs capitalize text-slate-600">{day}</span>
                    <select
                      className="input w-full text-sm"
                      value={dateRanges[editRangeIdx][day] || ""}
                      onChange={(e) => {
                        const next = [...dateRanges];
                        next[editRangeIdx] = { ...next[editRangeIdx], [day]: e.target.value };
                        setDateRanges(next);
                      }}
                    >
                      <option value="">NONE</option>
                      {bandOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>
            {rangeModalError ? (
              <p className="border-t border-rose-100 bg-rose-50 px-4 py-2 text-sm text-rose-800" role="alert">
                {rangeModalError}
              </p>
            ) : null}
            <div className="flex justify-end border-t border-slate-200 px-4 py-3">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  const r = dateRanges[editRangeIdx];
                  const df = (r.dateFrom || "").trim();
                  const dt = (r.dateTo || "").trim();
                  if (!df || !dt) {
                    setRangeModalError("Set both From and To dates.");
                    return;
                  }
                  if (df > dt) {
                    setRangeModalError(
                      "From must be on or before To. Put the earlier calendar day in From and the later day in To (e.g. From 2024-07-31, To 2024-09-01)."
                    );
                    return;
                  }
                  setRangeModalError("");
                  setEditRangeIdx(null);
                }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {editCloseIdx != null && closeOuts[editCloseIdx] ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden p-0 shadow-lg">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <h3 className="text-lg font-semibold text-slate-900">
                {closeOuts[editCloseIdx]._id ? "Modify Close Out" : "Add Close Out"}
              </h3>
              <button
                type="button"
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                aria-label="Close"
                onClick={() => setEditCloseIdx(null)}
              >
                <span className="text-xl leading-none" aria-hidden>
                  ×
                </span>
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
              <label className="block">
                <span className="mb-1 block text-xs text-slate-600">Type of Close Out</span>
                <select
                  className="input w-full text-sm"
                  value={Number(closeOuts[editCloseIdx].closeOutType) || 0}
                  onChange={(e) => {
                    const next = [...closeOuts];
                    next[editCloseIdx] = { ...next[editCloseIdx], closeOutType: Number(e.target.value) };
                    setCloseOuts(next);
                  }}
                >
                  <option value={0}>NONE</option>
                  <option value={1}>No Arrival/Departure</option>
                  <option value={2}>Closed Out</option>
                </select>
              </label>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-600">From</span>
                  <DateField
                    value={closeOuts[editCloseIdx].dateFrom}
                    onChange={(v) => {
                      const next = [...closeOuts];
                      next[editCloseIdx] = { ...next[editCloseIdx], dateFrom: v };
                      setCloseOuts(next);
                    }}
                    placeholder="From"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-600">To</span>
                  <DateField
                    value={closeOuts[editCloseIdx].dateTo}
                    onChange={(v) => {
                      const next = [...closeOuts];
                      next[editCloseIdx] = { ...next[editCloseIdx], dateTo: v };
                      setCloseOuts(next);
                    }}
                    placeholder="To"
                  />
                </label>
              </div>
            </div>
            <div className="flex justify-end border-t border-slate-200 px-4 py-3">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  const c = closeOuts[editCloseIdx];
                  if (Number(c.closeOutType) === 0 && (c.dateFrom || c.dateTo)) {
                    setError('Select a type of close out (not NONE) when From/To dates are set.');
                    return;
                  }
                  setError("");
                  setEditCloseIdx(null);
                }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {deleteConfirm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card w-full max-w-md">
            <h3 className="text-lg font-semibold text-slate-900">Remove {deleteConfirm.type}?</h3>
            <p className="mt-2 text-sm text-slate-600">{deleteConfirm.label}</p>
            <p className="mt-2 text-xs text-slate-500">Save changes at the bottom to persist to the server.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setDeleteConfirm(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary bg-rose-600 hover:bg-rose-700"
                onClick={() => {
                  const { type, index } = deleteConfirm;
                  if (type === "band") {
                    setRateBands(rateBands.filter((_, i) => i !== index));
                    if (editBandIdx === index) {
                      setBandModalErrors({});
                      setEditBandIdx(null);
                    } else if (editBandIdx != null && editBandIdx > index) {
                      setEditBandIdx((j) => j - 1);
                    }
                  }
                  if (type === "range") {
                    setDateRanges(dateRanges.filter((_, i) => i !== index));
                    if (editRangeIdx === index) setEditRangeIdx(null);
                    else if (editRangeIdx != null && editRangeIdx > index) setEditRangeIdx((j) => j - 1);
                  }
                  if (type === "closeout") {
                    setCloseOuts(closeOuts.filter((_, i) => i !== index));
                    if (editCloseIdx === index) setEditCloseIdx(null);
                    else if (editCloseIdx != null && editCloseIdx > index) setEditCloseIdx((j) => j - 1);
                  }
                  setDeleteConfirm(null);
                }}
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
