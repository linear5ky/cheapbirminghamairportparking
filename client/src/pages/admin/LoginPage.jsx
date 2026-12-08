import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { PasswordInput } from "../../components/PasswordInput.jsx";
import { useAuth } from "../../context/AuthContext.jsx";


export const LoginPage = () => {
  const navigate = useNavigate();
  const { login, loading, isAuthenticated, sessionReady } = useAuth();
  const [error, setError] = useState("");
  const [form, setForm] = useState({ email: "", password: "" });

  if (!sessionReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-brand-50 to-white px-4">
        <p className="text-sm text-slate-600">Loading session…</p>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    try {
      await login(form);
      navigate("/admin/dashboard");
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-brand-50 to-white px-4">
      <div className="card w-full max-w-md space-y-5">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-brand-700">Admin Portal</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Welcome back</h1>
          <p className="mt-1 text-sm text-slate-600">Sign in to manage bookings and operations.</p>
        </div>

        <form onSubmit={submit} className="space-y-4" aria-label="Login form">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Email</span>
            <input
              className="input"
              type="email"
              value={form.email}
              onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
              required
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Password</span>
            <PasswordInput
              autoComplete="current-password"
              value={form.password}
              onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
              required
            />
          </label>

          {error ? (
            <p className="rounded-lg bg-rose-50 p-2 text-sm text-rose-700" role="alert">
              {error}
            </p>
          ) : null}

          <button type="submit" className="btn-primary w-full" disabled={loading}>
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
};
