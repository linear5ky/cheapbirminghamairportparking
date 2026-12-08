import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";

export const SettingsPage = () => {
  const { token } = useAuth();
  const [form, setForm] = useState({
    smtpHost: "",
    smtpUser: "",
    smtpPass: "",
    smtpPort: 587,
    bccEmail: "",
    fromEmail: "",
    capacityLimit: 0
  });
  const [smtpPassSaved, setSmtpPassSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const response = await api.request("/settings", {}, token);
        setForm({
          smtpHost: response.data.smtpHost || "",
          smtpUser: response.data.smtpUser || "",
          // Write-only: the API never returns the password, only whether one is saved.
          smtpPass: "",
          smtpPort: response.data.smtpPort || 587,
          bccEmail: response.data.bccEmail || "",
          fromEmail: response.data.fromEmail || "",
          capacityLimit: response.data.capacityLimit || 0
        });
        setSmtpPassSaved(Boolean(response.data.smtpPassConfigured));
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [token]);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await api.request(
        "/settings",
        {
          method: "PUT",
          body: JSON.stringify({
            ...form,
            smtpPort: Number(form.smtpPort),
            capacityLimit: Number(form.capacityLimit)
          })
        },
        token
      );
      if (form.smtpPass) setSmtpPassSaved(true);
      setForm((prev) => ({ ...prev, smtpPass: "" }));
      setSuccess("Settings saved successfully.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Global settings</h2>
        <p className="text-sm text-slate-600">
          Email (SMTP) and general operational settings. Sender email is the From address. With Mailjet, SMTP
          user is the API key, and the sender must be an address on the linked domain.
        </p>
      </div>

      <form className="grid gap-4 md:grid-cols-2" onSubmit={submit}>
        {[
          ["smtpHost", "SMTP host", "text"],
          ["smtpUser", "SMTP user", "text"],
          ["smtpPass", "SMTP password", "password"],
          ["smtpPort", "SMTP port", "number"],
          ["fromEmail", "Sender email", "email"],
          ["bccEmail", "BCC email", "email"],
          ["capacityLimit", "Capacity limit", "number"]
        ].map(([field, label, type]) => (
          <label className="block" key={field}>
            <span className="mb-1 block text-sm text-slate-700">{label}</span>
            <input
              className="input"
              type={type}
              value={form[field]}
              onChange={(e) => setForm((prev) => ({ ...prev, [field]: e.target.value }))}
              placeholder={field === "smtpPass" && smtpPassSaved ? "Saved. Leave blank to keep it." : undefined}
              autoComplete={field === "smtpPass" ? "new-password" : undefined}
            />
          </label>
        ))}


        <div className="md:col-span-2">
          <button className="btn-primary" disabled={loading || saving}>
            {saving ? "Saving..." : "Save settings"}
          </button>
        </div>
      </form>

      {error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700" role="status">
          {success}
        </p>
      ) : null}
    </div>
  );
};
