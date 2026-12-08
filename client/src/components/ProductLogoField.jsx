import { useEffect, useId, useState } from "react";
import { api, productLogoUrl } from "../services/api.js";

/**
 * Product logo upload (JPEG, PNG, GIF, WebP), matching reference-app file input behaviour.
 * Stored value is the filename on the API (`tbl_products.logo`).
 */
export function ProductLogoField({ label, value, onChange, token, accept = "image/jpeg,image/png,image/gif,image/webp" }) {
  const inputId = useId();
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState("");
  const [previewOk, setPreviewOk] = useState(true);

  const previewUrl = productLogoUrl(value?.trim());

  useEffect(() => {
    setPreviewOk(true);
  }, [previewUrl]);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadErr("");
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await api.request("/products/upload-logo", { method: "POST", body: fd }, token);
      const filename = res?.data?.filename;
      if (!filename) throw new Error("Upload response missing filename");
      onChange({ target: { value: filename } });
    } catch (err) {
      setUploadErr(err?.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="min-w-0 space-y-2">
      <span className="block text-sm font-medium text-slate-700">{label}</span>
      <div className="flex flex-wrap items-center gap-2">
        <input type="file" accept={accept} className="sr-only" id={inputId} onChange={onFile} />
        <label htmlFor={inputId} className="btn-secondary inline-flex cursor-pointer text-sm">
          {uploading ? "Uploading…" : "Choose image"}
        </label>
        {value ? (
          <button
            type="button"
            className="text-xs font-medium text-slate-600 underline hover:text-slate-900"
            onClick={() => onChange({ target: { value: "" } })}
          >
            Clear
          </button>
        ) : null}
      </div>
      <input
        className="input font-mono text-sm"
        value={value}
        onChange={onChange}
        maxLength={255}
        placeholder="Filename (filled after upload or enter existing)"
        spellCheck={false}
      />
      {uploadErr ? (
        <p className="text-xs text-rose-600" role="alert">
          {uploadErr}
        </p>
      ) : null}
      {previewUrl && previewOk ? (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-2">
          <img src={previewUrl} alt="" className="max-h-24 max-w-full object-contain" onError={() => setPreviewOk(false)} />
        </div>
      ) : null}
    </div>
  );
}
