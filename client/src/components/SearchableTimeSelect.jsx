import { useEffect, useMemo, useRef, useState } from "react";

/** Matches legacy `get_booking_shift_time()` display (lowercase am/pm, midnight as `0:00 am`). */
function legacyShiftLabel(hour24, minute) {
  const mm = String(minute).padStart(2, "0");
  if (hour24 === 0) return `0:${mm} am`;
  if (hour24 < 12) return `${hour24}:${mm} am`;
  if (hour24 === 12) return `12:${mm} pm`;
  return `${hour24 - 12}:${mm} pm`;
}

/** 30-minute slots; `value` is `HH:mm` for APIs (legacy form used `HHmm` codes). */
const BOOKING_SHIFT_TIME_OPTIONS = (() => {
  const out = [];
  for (let h = 0; h < 24; h += 1) {
    for (const m of [0, 30]) {
      const value = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      out.push({ value, label: legacyShiftLabel(h, m) });
    }
  }
  return out;
})();

/**
 * Select2-style timing control: filter box + scrollable list (legacy add-booking parity).
 * @param {{ value: string, onChange: (v: string) => void, id?: string, disabled?: boolean, className?: string }} props
 */
export function SearchableTimeSelect({ value, onChange, id, disabled = false, className = "" }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef(null);

  const selectedLabel = useMemo(
    () => BOOKING_SHIFT_TIME_OPTIONS.find((o) => o.value === value)?.label ?? "Select time",
    [value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return BOOKING_SHIFT_TIME_OPTIONS;
    return BOOKING_SHIFT_TIME_OPTIONS.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.includes(q) ||
        o.value.replace(":", "").includes(q.replace(":", ""))
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className={`relative ${className}`} ref={rootRef}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="input flex w-full cursor-pointer items-center justify-between text-left disabled:cursor-not-allowed disabled:opacity-60"
        onClick={() => {
          if (disabled) return;
          setOpen((o) => !o);
          setQuery("");
        }}
      >
        <span>{selectedLabel}</span>
        <span className="text-slate-400" aria-hidden>
          ▾
        </span>
      </button>
      {open ? (
        <div
          className="absolute left-0 right-0 z-50 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
          role="listbox"
        >
          <div className="border-b border-slate-100 px-2 pb-2 pt-1">
            <input
              type="text"
              className="input w-full py-1.5 text-sm"
              placeholder="Filter times…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoComplete="off"
              autoFocus
              aria-label="Filter time list"
            />
          </div>
          <ul className="max-h-56 overflow-y-auto py-0.5">
            {filtered.length === 0 ? (
              <li className="px-3 py-2 text-sm text-slate-500">No matches</li>
            ) : (
              filtered.map((opt) => {
                const active = opt.value === value;
                return (
                  <li key={opt.value}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={`flex w-full px-3 py-2 text-left text-sm transition ${
                        active
                          ? "bg-brand-700 font-medium text-white"
                          : "text-slate-800 hover:bg-violet-50 hover:text-slate-900"
                      }`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                        setQuery("");
                      }}
                    >
                      {opt.label}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
