/** True when pixel is transparent or near-white (common logo padding). */
function isPaddingPixel(r, g, b, a, trimWhite = true) {
  if (a < 16) return true;
  if (trimWhite && r > 245 && g > 245 && b > 245) return true;
  return false;
}

export function loadImageFromFile(file) {
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read image"));
    };
    img.src = url;
  });
}

export function loadImageFromUrl(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image"));
    img.src = src;
  });
}

/**
 * Trim empty padding, then resize for web header use (max long edge 560px ≈ 2× retina).
 */
export function trimAndResizeImageElement(img, { maxLongEdge = 560, trimWhite = true } = {}) {
  const width = img.naturalWidth;
  const height = img.naturalHeight;

  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = width;
  srcCanvas.height = height;
  const srcCtx = srcCanvas.getContext("2d", { willReadFrequently: true });
  srcCtx.drawImage(img, 0, 0);

  const { data } = srcCtx.getImageData(0, 0, width, height);

  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (!isPaddingPixel(data[i], data[i + 1], data[i + 2], data[i + 3], trimWhite)) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }

  if (minX > maxX) {
    minX = 0;
    minY = 0;
    maxX = width - 1;
    maxY = height - 1;
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const longEdge = Math.max(cropW, cropH);
  const scale = longEdge > maxLongEdge ? maxLongEdge / longEdge : 1;
  const outW = Math.max(1, Math.round(cropW * scale));
  const outH = Math.max(1, Math.round(cropH * scale));

  const outCanvas = document.createElement("canvas");
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext("2d");
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = "high";
  outCtx.drawImage(srcCanvas, minX, minY, cropW, cropH, 0, 0, outW, outH);

  return {
    canvas: outCanvas,
    originalWidth: width,
    originalHeight: height,
    croppedWidth: cropW,
    croppedHeight: cropH,
    outputWidth: outW,
    outputHeight: outH,
    wasTrimmed: minX > 0 || minY > 0 || maxX < width - 1 || maxY < height - 1,
    wasResized: scale < 1
  };
}

function canvasToBlob(canvas, type = "image/png", quality = 0.92) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to encode image"));
      },
      type,
      quality
    );
  });
}

export async function prepareLogoFileForUpload(file, options) {
  const img = await loadImageFromFile(file);
  const result = trimAndResizeImageElement(img, options);
  const mime = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
  const blob = await canvasToBlob(result.canvas, mime);
  const ext = mime === "image/jpeg" ? ".jpg" : ".png";
  const baseName = (file.name || "logo").replace(/\.[^.]+$/, "") || "logo";
  const optimizedFile = new File([blob], `${baseName}-optimized${ext}`, { type: mime });

  return { file: optimizedFile, ...result };
}

export async function prepareLogoFromUrl(url, filename = "logo.png") {
  const img = await loadImageFromUrl(url);
  const result = trimAndResizeImageElement(img);
  const blob = await canvasToBlob(result.canvas, "image/png");
  const baseName = (filename || "logo").replace(/\.[^.]+$/, "") || "logo";
  const optimizedFile = new File([blob], `${baseName}-optimized.png`, { type: "image/png" });
  return { file: optimizedFile, ...result };
}
