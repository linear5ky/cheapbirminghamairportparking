import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarRange,
  CheckCircle,
  ChevronDown,
  Copy,
  Download,
  EyeOff,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Loader2,
  MoreHorizontal,
  Package,
  Pencil,
  RefreshCw,
  Trash2
} from "lucide-react";

const baseItem =
  "flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-50";
const neutralItem = `${baseItem} text-slate-700 hover:bg-slate-50`;
const dangerItem = `${baseItem} text-rose-700 hover:bg-rose-50`;

const iconCls = "h-4 w-4 shrink-0 opacity-90";

/**
 * @param {{ label: string, danger?: boolean, to?: string, icon?: import('react').ComponentType<{ className?: string }> }} item
 */
function resolveRowActionIcon(item) {
  if (item.icon) return item.icon;
  const L = (item.label || "").toLowerCase();

  if (item.danger || /\bdelete\b/i.test(item.label)) return Trash2;
  if (/duplicating/i.test(L)) return Loader2;
  if (/duplicat/i.test(L)) return Copy;
  if (/reset password|password reset/i.test(L)) return KeyRound;
  if (/new token|refresh token|regenerate/i.test(L)) return RefreshCw;
  if (/\bcsv\b/i.test(L)) return FileSpreadsheet;
  if (/\bpdf\b/i.test(L)) return FileText;
  if (/download/i.test(L)) return Download;
  if (/publish/i.test(L)) return CheckCircle;
  if (/hide/i.test(L)) return EyeOff;
  if (/manage range/i.test(L)) return CalendarRange;
  if (/edit product/i.test(L)) return Package;
  if (/\bedit\b/i.test(L)) return Pencil;
  if (item.to) return Pencil;
  return Pencil;
}

/**
 * @param {{ label: string, danger?: boolean, to?: string, icon?: import('react').ComponentType<{ className?: string }>, disabled?: boolean }} item
 */
function ActionIcon({ item }) {
  const Icon = resolveRowActionIcon(item);
  if (!Icon) return null;
  const spin = Icon === Loader2;
  return <Icon className={`${iconCls}${spin ? " animate-spin" : ""}`} aria-hidden />;
}

/**
 * Dropdown menu for a single table row. Closes on outside click and after each action.
 *
 * @typedef {{ type?: 'button', label: string, onClick?: () => void, to?: string, end?: boolean, disabled?: boolean, danger?: boolean, icon?: import('react').ComponentType<{ className?: string }>, key?: string }} TableRowActionButton
 * @typedef {{ type: 'divider' }} TableRowActionDivider
 * @typedef {TableRowActionButton | TableRowActionDivider} TableRowActionItem
 *
 * @param {{ items: TableRowActionItem[], align?: 'left' | 'right', label?: string, variant?: 'default' | 'compact', buttonClassName?: string }} props
 */
export function TableRowActionsMenu({
  items,
  align = "right",
  label = "Actions",
  variant = "default",
  buttonClassName = ""
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const close = () => setOpen(false);

  const filtered = items.filter(Boolean);
  if (!filtered.length) return null;

  const btnClass =
    variant === "compact"
      ? `btn-secondary inline-flex items-center gap-0.5 py-1 pl-2 pr-1.5 text-xs ${buttonClassName}`.trim()
      : `btn-secondary inline-flex items-center gap-1.5 py-1.5 pl-3 pr-2 text-sm ${buttonClassName}`.trim();

  return (
    <div
      className={`relative inline-block ${align === "right" ? "text-right" : "text-left"}`}
      ref={ref}
    >
      <button
        type="button"
        className={btnClass}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
      >
        {variant === "compact" ? (
          <MoreHorizontal className="h-4 w-4 shrink-0" aria-hidden />
        ) : (
          <>
            <span>{label}</span>
            <ChevronDown className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
          </>
        )}
      </button>
      {open ? (
        <ul
          className={`absolute z-30 mt-1 min-w-[12.5rem] rounded-xl border border-slate-200 bg-white py-1 shadow-lg ${
            align === "right" ? "right-0" : "left-0"
          }`}
          role="menu"
        >
          {filtered.map((item, i) => {
            if (item.type === "divider") {
              return <li key={`d-${i}`} role="separator" className="my-1 border-t border-slate-100" aria-hidden />;
            }
            const cls = item.danger ? dangerItem : neutralItem;
            if (item.to) {
              return (
                <li key={item.key ?? `${item.label}-${i}`} role="none">
                  <Link role="menuitem" to={item.to} end={item.end} className={cls} onClick={close}>
                    <ActionIcon item={item} />
                    <span className="min-w-0">{item.label}</span>
                  </Link>
                </li>
              );
            }
            return (
              <li key={item.key ?? `${item.label}-${i}`} role="none">
                <button
                  type="button"
                  role="menuitem"
                  className={cls}
                  disabled={item.disabled}
                  onClick={() => {
                    item.onClick?.();
                    close();
                  }}
                >
                  <ActionIcon item={item} />
                  <span className="min-w-0">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
