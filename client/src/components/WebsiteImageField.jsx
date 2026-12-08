import { useEffect, useId, useState } from "react";
import { api, websiteAssetUrl } from "../services/api.js";
import { prepareLogoFileForUpload, prepareLogoFromUrl } from "../utils/logoImageProcessing.js";

/** Display + validation hints per asset type (public header vs reviews banner). */
export const WEBSITE_IMAGE_SPECS = {
  logo: {
    title: "Site logo",
    recommend:
      "Recommended: 280 × 80 px wide PNG (icon + name side by side, not stacked). Avoid square files like 2000×2000 — they look tiny and blurry in the header.",
    idealWidth: [180, 420],
    idealHeight: [40, 120],
    aspectMin: 2,
    aspectMax: 6,
    headerPreviewHeight: 72,
    headerPreviewMaxWidth: 280
  },
  reviews: {
    title: "Reviews banner",
    recommend:
      "Recommended: 1200 × 280 px wide banner (JPG or PNG). Shown above the customer reviews section.",
    idealWidth: [800, 1600],
    idealHeight: [120, 400],
    aspectMin: 2.5,
    aspectMax: 8,
    headerPreviewHeight: null,
    headerPreviewMaxWidth: null
  }
};

function loadImageDimensions(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error("Could not read image dimensions"));
    img.src = src;
  });
}

function analyzeDimensions(width, height, spec) {
  if (!width || !height) return null;
  const aspect = width / height;
  const warnings = [];

  if (width < spec.idealWidth[0] || height < spec.idealHeight[0]) {
    warnings.push(
      `Smaller than recommended (min ~${spec.idealWidth[0]}×${spec.idealHeight[0]} px). It may look soft on large screens.`
    );
  }
  if (width > spec.idealWidth[1] * 2 || height > spec.idealHeight[1] * 2) {
    warnings.push(
      "Very large canvas — empty padding makes the logo look tiny on the site. Re-export trimmed, or use Optimize below."
    );
  }
  if (aspect >= 0.85 && aspect <= 1.15) {
    warnings.push(
      `Square logo (${width}×${height}). The header shows logos at ~72 px tall, so icon + text stacked vertically becomes unreadable. Use a wide horizontal logo (~280×80 px).`
    );
  } else if (aspect < spec.aspectMin) {
    warnings.push(
      `Too tall (${width}×${height}). Header logos work best wide (~3:1), e.g. 280×80 px with icon and name on one line.`
    );
  }
  if (aspect > spec.aspectMax) {
    warnings.push(`Very wide (${width}×${height}). Crop excess blank space left/right of the logo.`);
  }

  if (warnings.length === 0) {
    return {
      status: "good",
      summary: `${width}×${height} px — good fit.`,
      warnings: []
    };
  }

  return {
    status: "warn",
    summary: `${width}×${height} px`,
    warnings
  };
}

/**
 * Image upload for domain logo / reviews banner. Filename is stored on the website record;
 * users can still type or paste a filename for existing assets.
 */
export function WebsiteImageField({
  label,
  value,
  onChange,
  token,
  variant = "logo",
  accept = "image/jpeg,image/png,image/gif,image/webp"
}) {
  const inputId = useId();
  const spec = WEBSITE_IMAGE_SPECS[variant] || WEBSITE_IMAGE_SPECS.logo;

  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState("");
  const [previewOk, setPreviewOk] = useState(true);
  const [dimensionFeedback, setDimensionFeedback] = useState(null);
  const [optimizeNote, setOptimizeNote] = useState("");

  const previewUrl = websiteAssetUrl(value?.trim());
  const isLogo = variant === "logo";

  async function uploadLogoFile(file, dimensionOverride) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await api.request("/websites/upload-asset", { method: "POST", body: fd }, token);
      const filename = res?.data?.filename;
      if (!filename) throw new Error("Upload response missing filename");
      onChange({ target: { value: filename } });
      if (dimensionOverride) {
        setDimensionFeedback(analyzeDimensions(dimensionOverride.width, dimensionOverride.height, spec));
      }
    } catch (err) {
      setUploadErr(err?.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  useEffect(() => {
    setPreviewOk(true);
  }, [previewUrl]);

  useEffect(() => {
    if (!previewUrl || !previewOk) {
      setDimensionFeedback(null);
      return;
    }
    let cancelled = false;
    loadImageDimensions(previewUrl)
      .then(({ width, height }) => {
        if (!cancelled) setDimensionFeedback(analyzeDimensions(width, height, spec));
      })
      .catch(() => {
        if (!cancelled) setDimensionFeedback(null);
      });
    return () => {
      cancelled = true;
    };
  }, [previewUrl, previewOk, spec]);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadErr("");
    setOptimizeNote("");
    setDimensionFeedback(null);

    let fileToUpload = file;

    if (isLogo) {
      try {
        const optimized = await prepareLogoFileForUpload(file);
        fileToUpload = optimized.file;
        setDimensionFeedback(analyzeDimensions(optimized.outputWidth, optimized.outputHeight, spec));
        if (optimized.wasTrimmed || optimized.wasResized) {
          setOptimizeNote(
            `Auto-optimized from ${optimized.originalWidth}×${optimized.originalHeight} to ${optimized.outputWidth}×${optimized.outputHeight} px (trimmed padding, sized for web).`
          );
        }
      } catch {
        const objectUrl = URL.createObjectURL(file);
        try {
          const { width, height } = await loadImageDimensions(objectUrl);
          setDimensionFeedback(analyzeDimensions(width, height, spec));
        } catch {
          /* non-fatal */
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      }
    } else {
      const objectUrl = URL.createObjectURL(file);
      try {
        const { width, height } = await loadImageDimensions(objectUrl);
        setDimensionFeedback(analyzeDimensions(width, height, spec));
      } catch {
        /* non-fatal */
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    }

    await uploadLogoFile(fileToUpload);
  };

  const reoptimizeExisting = async () => {
    if (!previewUrl || !isLogo) return;
    setUploadErr("");
    setOptimizeNote("");
    setUploading(true);
    try {
      const optimized = await prepareLogoFromUrl(previewUrl, value || "logo.png");
      setOptimizeNote(
        `Optimized from ${optimized.originalWidth}×${optimized.originalHeight} to ${optimized.outputWidth}×${optimized.outputHeight} px.`
      );
      await uploadLogoFile(optimized.file, {
        width: optimized.outputWidth,
        height: optimized.outputHeight
      });
    } catch (err) {
      setUploadErr(err?.message || "Could not optimize logo");
      setUploading(false);
    }
  };

  const clear = () => {
    onChange({ target: { value: "" } });
    setDimensionFeedback(null);
    setOptimizeNote("");
  };

  const showReoptimize =
    isLogo && previewUrl && previewOk && dimensionFeedback?.status === "warn" && !uploading;

  return (
    <div className="min-w-0 space-y-2">
      <span className="block text-sm font-medium text-slate-700">{label}</span>
      <p className="text-xs leading-relaxed text-slate-500">{spec.recommend}</p>
      <div className="flex flex-wrap items-center gap-2">
        <input type="file" accept={accept} className="sr-only" id={inputId} onChange={onFile} />
        <label htmlFor={inputId} className="btn-secondary inline-flex cursor-pointer text-sm">
          {uploading ? "Uploading…" : "Choose image"}
        </label>
        {value ? (
          <button
            type="button"
            className="text-xs font-medium text-slate-600 underline hover:text-slate-900"
            onClick={clear}
          >
            Clear
          </button>
        ) : null}
        {showReoptimize ? (
          <button
            type="button"
            className="text-xs font-medium text-cyan-800 underline hover:text-cyan-950"
            onClick={reoptimizeExisting}
          >
            Trim padding &amp; re-upload
          </button>
        ) : null}
      </div>
      <input
        className="input font-mono text-sm"
        value={value}
        onChange={onChange}
        maxLength={255}
        placeholder="Filename (filled after upload or type existing)"
        spellCheck={false}
      />
      {uploadErr ? (
        <p className="text-xs text-rose-600" role="alert">
          {uploadErr}
        </p>
      ) : null}
      {optimizeNote ? (
        <p className="text-xs leading-relaxed text-cyan-900" role="status">
          {optimizeNote}
        </p>
      ) : null}
      {dimensionFeedback ? (
        <div
          className={`rounded-lg border px-3 py-2 text-xs leading-relaxed ${
            dimensionFeedback.status === "good"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-amber-200 bg-amber-50 text-amber-950"
          }`}
          role="status"
        >
          <p className="font-semibold">{dimensionFeedback.summary}</p>
          {dimensionFeedback.warnings.map((w) => (
            <p key={w} className="mt-1">
              {w}
            </p>
          ))}
        </div>
      ) : null}
      {previewUrl && previewOk ? (
        <div className="space-y-2">
          {variant === "logo" && spec.headerPreviewHeight ? (
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <p className="border-b border-slate-100 bg-slate-50 px-2 py-1 text-[0.625rem] font-semibold uppercase tracking-wide text-slate-500">
                Header preview
              </p>
              <div className="flex min-h-[4.5rem] items-center px-3 py-2">
                <img
                  src={previewUrl}
                  alt=""
                  className="object-contain"
                  style={{
                    maxHeight: spec.headerPreviewHeight,
                    maxWidth: spec.headerPreviewMaxWidth,
                    width: "auto",
                    height: "auto"
                  }}
                  onLoad={(e) => {
                    const { naturalWidth, naturalHeight } = e.currentTarget;
                    setDimensionFeedback(analyzeDimensions(naturalWidth, naturalHeight, spec));
                  }}
                  onError={() => setPreviewOk(false)}
                />
              </div>
            </div>
          ) : null}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-2">
            <p className="mb-1.5 text-[0.625rem] font-semibold uppercase tracking-wide text-slate-500">
              Full image
            </p>
            <img
              src={previewUrl}
              alt=""
              className="max-h-28 max-w-full object-contain"
              onLoad={(e) => {
                const { naturalWidth, naturalHeight } = e.currentTarget;
                setDimensionFeedback(analyzeDimensions(naturalWidth, naturalHeight, spec));
              }}
              onError={() => setPreviewOk(false)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
