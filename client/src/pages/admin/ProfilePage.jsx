import { useEffect, useState } from "react";
import { Spinner } from "../../components/Spinner.jsx";
import { PasswordInput } from "../../components/PasswordInput.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";

export const ProfilePage = () => {
  const { token, user, refreshUser } = useAuth();
  const [profile, setProfile] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: ""
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [pwd, setPwd] = useState({
    currentPassword: "",
    newPassword: "",
    confirm: ""
  });

  useEffect(() => {
    if (!user) return;
    setProfile({
      firstName: user.firstName || "",
      lastName: user.lastName || "",
      email: user.email || "",
      phone: user.phone || ""
    });
    setLoading(false);
  }, [user]);

  const saveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await api.request(
        "/auth/profile",
        {
          method: "PATCH",
          body: JSON.stringify({
            firstName: profile.firstName,
            lastName: profile.lastName,
            email: profile.email,
            phone: profile.phone
          })
        },
        token
      );
      setSuccess("Profile saved.");
      await refreshUser();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    if (pwd.newPassword !== pwd.confirm) {
      setError("New passwords do not match.");
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await api.request(
        "/auth/change-password",
        {
          method: "POST",
          body: JSON.stringify({
            currentPassword: pwd.currentPassword,
            newPassword: pwd.newPassword
          })
        },
        token
      );
      setSuccess("Password updated.");
      setPwd({ currentPassword: "", newPassword: "", confirm: "" });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <Spinner label="Loading profile..." />;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card">
        <h2 className="text-lg font-semibold text-slate-900">Your profile</h2>
        <p className="mb-4 text-sm text-slate-600">Update your name, email, and phone.</p>
        <form className="space-y-3" onSubmit={saveProfile}>
          <label className="block">
            <span className="mb-1 block text-sm text-slate-700">First name</span>
            <input
              className="input"
              required
              value={profile.firstName}
              onChange={(e) => setProfile((p) => ({ ...p, firstName: e.target.value }))}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-slate-700">Last name</span>
            <input
              className="input"
              required
              value={profile.lastName}
              onChange={(e) => setProfile((p) => ({ ...p, lastName: e.target.value }))}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-slate-700">Email</span>
            <input
              className="input"
              type="email"
              required
              value={profile.email}
              onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-slate-700">Phone</span>
            <input
              className="input"
              value={profile.phone}
              onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
            />
          </label>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Saving…" : "Save profile"}
          </button>
        </form>
      </section>

      <section className="card">
        <h2 className="text-lg font-semibold text-slate-900">Change password</h2>
        <p className="mb-4 text-sm text-slate-600">Use your current password to set a new one.</p>
        <form className="space-y-3" onSubmit={savePassword}>
          <label className="block">
            <span className="mb-1 block text-sm text-slate-700">Current password</span>
            <PasswordInput
              required
              minLength={8}
              autoComplete="current-password"
              value={pwd.currentPassword}
              onChange={(e) => setPwd((p) => ({ ...p, currentPassword: e.target.value }))}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-slate-700">New password</span>
            <PasswordInput
              required
              minLength={8}
              autoComplete="new-password"
              value={pwd.newPassword}
              onChange={(e) => setPwd((p) => ({ ...p, newPassword: e.target.value }))}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-slate-700">Confirm new password</span>
            <PasswordInput
              required
              minLength={8}
              autoComplete="new-password"
              value={pwd.confirm}
              onChange={(e) => setPwd((p) => ({ ...p, confirm: e.target.value }))}
            />
          </label>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Updating…" : "Update password"}
          </button>
        </form>
      </section>

      {error ? (
        <p className="lg:col-span-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="lg:col-span-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" role="status">
          {success}
        </p>
      ) : null}
    </div>
  );
};
