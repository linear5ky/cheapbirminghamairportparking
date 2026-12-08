export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1";

/** Public URL for a website logo/reviews file stored via POST /websites/upload-asset. */
export function websiteAssetUrl(filename) {
  if (!filename || typeof filename !== "string") return null;
  const base = API_BASE_URL.replace(/\/$/, "");
  return `${base}/uploads/websites/${encodeURIComponent(filename)}`;
}

/** Public URL for a product logo stored via POST /products/upload-logo. */
export function productLogoUrl(filename) {
  if (!filename || typeof filename !== "string") return null;
  const base = API_BASE_URL.replace(/\/$/, "");
  return `${base}/uploads/products/${encodeURIComponent(filename)}`;
}

/** Flatten Zod-style { fieldErrors, formErrors } for display when message is empty or generic. */
function formatErrorDetails(details) {
  if (!details || typeof details !== "object") return "";
  const lines = [];
  const walk = (obj, prefix = "") => {
    if (!obj || typeof obj !== "object") return;
    for (const [k, v] of Object.entries(obj)) {
      if (Array.isArray(v) && v.every((x) => typeof x === "string")) {
        if (v.length) lines.push(`${prefix}${k}: ${v.join(", ")}`);
      } else if (v && typeof v === "object" && !Array.isArray(v)) {
        walk(v, `${prefix}${k}.`);
      }
    }
  };
  if (details.fieldErrors) walk(details.fieldErrors);
  if (Array.isArray(details.formErrors)) {
    for (const fe of details.formErrors) {
      if (fe) lines.push(fe);
    }
  }
  return lines.join("; ");
}

function buildErrorMessage(data, status) {
  const msg = typeof data?.message === "string" ? data.message.trim() : "";
  if (msg) return msg;
  const err = typeof data?.error === "string" ? data.error.trim() : "";
  if (err) return err;
  const detailStr = formatErrorDetails(data?.details);
  if (detailStr) return detailStr;
  return `Request failed (${status})`;
}

const getHeaders = (token, isFormData) => ({
  ...(!isFormData ? { "Content-Type": "application/json" } : {}),
  ...(token ? { Authorization: `Bearer ${token}` } : {})
});

let refreshAccessToken = async () => null;

/** One in-flight refresh at a time — server rotates refresh tokens, so parallel 401s must share the same refresh. */
let refreshInFlight = null;

async function refreshOnce() {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      return await refreshAccessToken();
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

export const configureApiAuth = (handlers) => {
  if (handlers?.refreshAccessToken) {
    refreshAccessToken = handlers.refreshAccessToken;
  }
};

export const api = {
  async request(path, options = {}, token) {
    const exec = async (authToken) => {
      const isFormData = options.body instanceof FormData;
      const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        credentials: "include",
        headers: {
          ...getHeaders(authToken, isFormData),
          ...(options.headers || {})
        }
      });
      const text = await response.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = {};
      }
      return { response, data };
    };

    let { response, data } = await exec(token);

    const isAuthPath = path.includes("/auth/login") || path.includes("/auth/register") || path.includes("/auth/refresh");
    if (response.status === 401 && token && !isAuthPath) {
      const newToken = await refreshOnce();
      if (newToken) {
        ({ response, data } = await exec(newToken));
      }
    }

    if (!response.ok) {
      throw new Error(buildErrorMessage(data, response.status));
    }
    return data;
  },

  async downloadBlob(path, token) {
    const exec = async (authToken) =>
      fetch(`${API_BASE_URL}${path}`, {
        credentials: "include",
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {}
      });

    let response = await exec(token);
    const isAuthPath = path.includes("/auth/");
    if (response.status === 401 && token && !isAuthPath) {
      const newToken = await refreshOnce();
      if (newToken) {
        response = await exec(newToken);
      }
    }
    if (!response.ok) {
      throw new Error(`Download failed (${response.status})`);
    }
    return response.blob();
  }
};
