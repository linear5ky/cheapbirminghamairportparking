import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, API_BASE_URL, configureApiAuth } from "../services/api.js";

const AuthContext = createContext(null);

/** Legacy keys — removed on boot so tokens are not kept in localStorage (XSS). */
const LEGACY_TOKEN_KEY = "booking_mern_token";
const LEGACY_REFRESH_KEY = "booking_mern_refresh";
const LEGACY_USER_KEY = "booking_mern_user";

function clearLegacyStorage() {
  localStorage.removeItem(LEGACY_TOKEN_KEY);
  localStorage.removeItem(LEGACY_REFRESH_KEY);
  localStorage.removeItem(LEGACY_USER_KEY);
}

/** Read JWT `exp` (ms) without verifying — only used to refresh before expiry. */
function getJwtExpMs(jwt) {
  if (!jwt || typeof jwt !== "string") return null;
  const parts = jwt.split(".");
  if (parts.length < 2) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64.length % 4;
    const padded = pad ? b64 + "=".repeat(4 - pad) : b64;
    const payload = JSON.parse(atob(padded));
    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);
  /** False until first cookie/session check finishes (avoid login flash for returning users). */
  const [sessionReady, setSessionReady] = useState(false);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToken(null);
        setUser(null);
        return null;
      }
      const access = data.accessToken || data.token;
      if (!access) return null;
      setToken(access);
      if (data.user) {
        setUser(data.user);
      }
      return access;
    } catch {
      setToken(null);
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    configureApiAuth({ refreshAccessToken: refreshSession });
  }, [refreshSession]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      clearLegacyStorage();
      await refreshSession();
      if (!cancelled) {
        setSessionReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshSession]);

  /** Proactive refresh — refresh token is HttpOnly; we only watch access JWT expiry. */
  useEffect(() => {
    if (!token) return undefined;

    const maybeRefresh = async () => {
      const exp = getJwtExpMs(token);
      if (exp == null) return;
      const skewMs = 90_000;
      if (exp - Date.now() <= skewMs) {
        await refreshSession();
      }
    };

    const id = window.setInterval(maybeRefresh, 60_000);
    void maybeRefresh();
    return () => window.clearInterval(id);
  }, [token, refreshSession]);

  const login = async ({ email, password }) => {
    setLoading(true);
    try {
      const response = await api.request("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
      const access = response.accessToken || response.token;
      setToken(access);
      setUser(response.user ?? null);
    } finally {
      setLoading(false);
    }
  };

  const refreshUser = useCallback(async () => {
    if (!token) return;
    try {
      const res = await api.request("/auth/me", {}, token);
      if (res.user) {
        setUser(res.user);
      }
    } catch {
      /* ignore */
    }
  }, [token]);

  const logout = async () => {
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });
    } catch {
      /* ignore */
    }
    setToken(null);
    setUser(null);
    clearLegacyStorage();
  };

  const value = useMemo(
    () => ({
      token,
      user,
      loading,
      sessionReady,
      isAuthenticated: Boolean(token),
      login,
      logout,
      refreshUser
    }),
    [token, user, loading, sessionReady, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
};
