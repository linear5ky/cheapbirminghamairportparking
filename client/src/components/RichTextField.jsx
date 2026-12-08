import { useCallback, useMemo, useState } from "react";
import ReactQuill from "react-quill";
import "react-quill/dist/quill.snow.css";
import { sanitizeHtml } from "../utils/sanitizeHtml.js";

const toolbarOptions = [
  [{ header: [1, 2, 3, false] }],
  ["bold", "italic", "underline", "strike"],
  [{ list: "ordered" }, { list: "bullet" }],
  [{ indent: "-1" }, { indent: "+1" }],
  ["link", "blockquote", "code-block"],
  ["clean"]
];

const formats = [
  "header",
  "bold",
  "italic",
  "underline",
  "strike",
  "list",
  "bullet",
  "indent",
  "link",
  "blockquote",
  "code-block"
];

/**
 * Rich text (Quill) with optional raw HTML editing, similar to legacy “Source” mode.
 */
export function RichTextField({ label, value, onChange, minEditorHeight = 220 }) {
  const [sourceMode, setSourceMode] = useState(false);

  const modules = useMemo(
    () => ({
      toolbar: toolbarOptions,
      clipboard: { matchVisual: false }
    }),
    []
  );

  const handleQuillChange = useCallback(
    (html) => {
      onChange(html);
    },
    [onChange]
  );

  return (
    <div className="min-w-0">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-slate-700">{label}</span>
        <button
          type="button"
          className="rounded-md px-2 py-1 text-xs font-semibold text-brand-800 ring-1 ring-brand-200 transition hover:bg-brand-50"
          onClick={() => setSourceMode((s) => !s)}
        >
          {sourceMode ? "Visual editor" : "HTML source"}
        </button>
      </div>
      {sourceMode ? (
        <textarea
          className="input min-h-[200px] resize-y font-mono text-xs leading-relaxed"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
        />
      ) : (
        <div className="rich-text-field overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
          <ReactQuill
            theme="snow"
            value={sanitizeHtml(value)}
            onChange={handleQuillChange}
            modules={modules}
            formats={formats}
            style={{ minHeight: minEditorHeight }}
            className="[&_.ql-container]:min-h-[180px] [&_.ql-editor]:min-h-[160px] [&_.ql-editor]:text-sm [&_.ql-toolbar]:border-slate-200 [&_.ql-toolbar]:border-x-0 [&_.ql-toolbar]:border-t-0 [&_.ql-container]:border-0 [&_.ql-container]:border-t [&_.ql-container]:border-slate-200 [&_.ql-container]:font-sans"
          />
        </div>
      )}
    </div>
  );
}
