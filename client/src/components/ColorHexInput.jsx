/**
 * Native color picker + hex text field. Typing #RGB / #RRGGBB (with or without #) is supported;
 * the swatch updates when the value is valid hex; otherwise the picker shows a fallback until
 * the value parses or the user picks a color.
 */
function parseHexForPicker(str) {
  if (str == null) return null;
  let s = String(str).trim();
  if (!s) return null;
  if (!s.startsWith("#")) s = `#${s}`;
  const hex3 = /^#([0-9a-fA-F]{3})$/;
  const hex6 = /^#([0-9a-fA-F]{6})$/;
  const m3 = s.match(hex3);
  if (m3) {
    const [, h] = m3;
    return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toLowerCase();
  }
  if (hex6.test(s)) return s.slice(0, 7).toLowerCase();
  return null;
}

export function ColorHexInput({ value, onChange, required, placeholder = "#0F172A", id, "aria-invalid": ariaInvalid }) {
  const pickerSafe = parseHexForPicker(value) ?? "#000000";

  const forward = (ev) => onChange(ev);

  return (
    <div className="flex items-stretch gap-2">
      <input
        id={id ? `${id}-picker` : undefined}
        type="color"
        className="h-10 w-[3.25rem] shrink-0 cursor-pointer rounded-lg border border-slate-300 bg-white p-1 shadow-sm"
        value={pickerSafe}
        onChange={(e) => {
          const v = e.target.value.toUpperCase();
          forward({ target: { value: v } });
        }}
        title="Choose color"
        aria-label="Color picker"
      />
      <input
        id={id}
        type="text"
        className="input min-w-0 flex-1 font-mono text-sm"
        value={value}
        onChange={forward}
        required={required}
        placeholder={placeholder}
        maxLength={32}
        spellCheck={false}
        autoComplete="off"
        aria-invalid={ariaInvalid}
      />
    </div>
  );
}
