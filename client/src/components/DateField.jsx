import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DayPicker, getDefaultClassNames } from "react-day-picker";
import { format, isValid, parse } from "date-fns";
import { Calendar } from "lucide-react";
import "react-day-picker/style.css";

const ISO = "yyyy-MM-dd";
const DISPLAY = "dd MMM yyyy";

function parseIso(value) {
  if (!value || typeof value !== "string") return undefined;
  const d = parse(value, ISO, new Date());
  return isValid(d) ? d : undefined;
}

function buildDisabled(minStr, maxStr) {
  const minD = minStr ? parseIso(minStr) : undefined;
  const maxD = maxStr ? parseIso(maxStr) : undefined;
  const matchers = [];
  if (minD) matchers.push({ before: minD });
  if (maxD) matchers.push({ after: maxD });
  return matchers.length ? matchers : undefined;
}

/**
 * Single-date picker with calendar popover (react-day-picker). Value is always `YYYY-MM-DD` or "".
 */
export function DateField({
  id,
  value,
  onChange,
  disabled = false,
  min,
  max,
  placeholder = "Select date",
  className = "",
  buttonClassName = "",
  required = false,
  variant = "default",
  /** Shown when a date is selected (value is still `YYYY-MM-DD`). */
  displayFormat = DISPLAY
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const [panelPos, setPanelPos] = useState({ top: 0, left: 0 });

  const selected = parseIso(value);
  const disabledDays = buildDisabled(min, max);

  /** Place popover in the viewport: prefer below the trigger, flip above if there is not enough room. */
  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const panelW = 320;
    const margin = 8;
    const gap = 6;
    let left = r.left;
    if (left + panelW > window.innerWidth - margin) {
      left = Math.max(margin, window.innerWidth - panelW - margin);
    }

    const measuredH = panelRef.current?.offsetHeight;
    const estH = measuredH && measuredH > 0 ? measuredH : 340;

    let top = r.bottom + gap;
    const bottomEdge = top + estH;
    if (bottomEdge > window.innerHeight - margin) {
      const aboveTop = r.top - estH - gap;
      const fitsAbove = aboveTop >= margin;
      const spaceBelow = window.innerHeight - margin - top;
      const spaceAbove = r.top - margin;
      if (fitsAbove && (spaceAbove >= estH || spaceAbove > spaceBelow)) {
        top = aboveTop;
      } else {
        top = Math.max(margin, window.innerHeight - margin - estH);
      }
    }

    setPanelPos({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const id = requestAnimationFrame(() => updatePosition());
    return () => cancelAnimationFrame(id);
  }, [open, updatePosition, value, min, max]);

  useEffect(() => {
    if (!open) return;
    const onScroll = () => updatePosition();
    const onResize = () => updatePosition();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => {
      const t = e.target;
      if (triggerRef.current?.contains(t)) return;
      if (panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const yearNow = new Date().getFullYear();
  const fromYear = min ? (parseIso(min)?.getFullYear() ?? yearNow - 80) : yearNow - 80;
  const toYear = max ? (parseIso(max)?.getFullYear() ?? yearNow + 20) : yearNow + 20;

  const bgMuted = variant === "muted" ? "bg-slate-50" : "bg-white";

  const def = getDefaultClassNames();

  const panel = open ? (
    <div
      ref={panelRef}
      className="date-field-popover fixed z-[9999] max-h-[calc(100vh-1rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 shadow-soft ring-1 ring-slate-900/5"
      style={{
        top: panelPos.top,
        left: panelPos.left,
        ["--rdp-accent-color"]: "#0e7490",
        ["--rdp-accent-background-color"]: "#cffafe",
        ["--rdp-dropdown-gap"]: "0.875rem",
        ["--rdp-nav-height"]: "3rem",
        ["--rdp-day-height"]: "2.25rem",
        ["--rdp-day-width"]: "2.25rem",
        ["--rdp-day_button-height"]: "2.125rem",
        ["--rdp-day_button-width"]: "2.125rem"
      }}
      role="dialog"
      aria-label="Choose date"
    >
      <DayPicker
        mode="single"
        selected={selected}
        onSelect={(d) => {
          onChange?.(d ? format(d, ISO) : "");
          setOpen(false);
        }}
        defaultMonth={selected ?? new Date()}
        disabled={disabledDays}
        captionLayout="dropdown"
        fromYear={fromYear}
        toYear={toYear}
        classNames={{
          ...def,
          root: `${def.root} font-sans text-sm text-slate-800`,
          month_caption: `${def.month_caption} mb-2 px-1.5 pt-1 pb-1.5 font-semibold text-slate-900`,
          nav: `${def.nav} items-center gap-1 pr-0.5`,
          button_previous: `${def.button_previous} rounded-lg border border-slate-200 bg-white hover:bg-slate-50`,
          button_next: `${def.button_next} rounded-lg border border-slate-200 bg-white hover:bg-slate-50`,
          weekday: `${def.weekday} text-xs font-medium uppercase tracking-wide text-slate-500`,
          day: `${def.day} p-0`,
          day_button: `${def.day_button} rounded-lg font-medium text-slate-800 hover:bg-slate-100`,
          today: `${def.today} font-semibold text-brand-700`,
          outside: `${def.outside} text-slate-400`,
          disabled: `${def.disabled} opacity-40`,
          dropdown_root: `${def.dropdown_root} rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-sm`,
          dropdown: `${def.dropdown} cursor-pointer rounded-md bg-white`
        }}
      />
    </div>
  ) : null;

  return (
    <div className={className}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-required={required || undefined}
        onClick={() => !disabled && setOpen((o) => !o)}
        className={`input flex w-full items-center justify-between gap-2 text-left ${bgMuted} ${disabled ? "cursor-not-allowed opacity-60" : ""} ${buttonClassName}`}
      >
        <span className={selected ? "text-slate-900" : "text-slate-400"}>
          {selected ? format(selected, displayFormat) : placeholder}
        </span>
        <Calendar className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
      </button>
      {typeof document !== "undefined" && panel ? createPortal(panel, document.body) : null}
    </div>
  );
}
