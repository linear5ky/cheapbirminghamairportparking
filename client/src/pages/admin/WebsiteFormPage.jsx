import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ColorHexInput } from "../../components/ColorHexInput.jsx";
import { RichTextField } from "../../components/RichTextField.jsx";
import { WebsiteImageField } from "../../components/WebsiteImageField.jsx";
import { Spinner } from "../../components/Spinner.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";

const emptyForm = {
  shortCode: "",
  webName: "",
  airportName: "",
  domain: "",
  legalName: "",
  email: "",
  type: "AIRPORT",
  title: "",
  metaDescription: "",
  logo: "",
  reviews: "",
  introduction: "",
  customerService: "",
  footer: "",
  termsConditions: "",
  privacyPolicy: "",
  contactUs: "",
  whyChoose: "",
  headerColor: "#0F172A",
  footerColor: "#06B6D4",
  googleAnalyticsId: "",
  googleAdwordsId: "",
  googleConversionEventId: "",
  secretKey: "",
  stripeSecretConfigured: false,
  clearSecretKey: false,
  publisherKey: "",
  cur: "GBP",
  paymentRedirection: "self"
};

function apiToForm(w) {
  return {
    shortCode: w.shortCode ?? "",
    webName: w.webName ?? "",
    airportName: w.airportName ?? "",
    domain: w.domain ?? "",
    legalName: w.legalName ?? "",
    email: w.email ?? "",
    type: w.type === "PORT" ? "PORT" : "AIRPORT",
    title: w.title ?? "",
    metaDescription: w.metaDescription ?? "",
    logo: w.logo ?? "",
    reviews: w.reviews ?? "",
    introduction: w.introduction ?? "",
    customerService: w.customerService ?? "",
    footer: w.footer ?? "",
    termsConditions: w.termsConditions ?? "",
    privacyPolicy: w.privacyPolicy ?? "",
    contactUs: w.contactUs ?? "",
    whyChoose: w.whyChoose ?? "",
    headerColor: w.headerColor || "#0F172A",
    footerColor: w.footerColor || "#06B6D4",
    googleAnalyticsId: w.googleAnalyticsId ?? "",
    googleAdwordsId: w.googleAdwordsId ?? "",
    googleConversionEventId: w.googleConversionEventId ?? "",
    // The API never returns the secret, only whether one is saved.
    secretKey: "",
    stripeSecretConfigured: Boolean(w.stripeSecretConfigured),
    clearSecretKey: false,
    publisherKey: w.publisherKey ?? "",
    cur: w.cur || "GBP",
    paymentRedirection: (w.paymentRedirection ?? "").trim() || "self"
  };
}

function formToPayload(f) {
  return {
    shortCode: f.shortCode.trim(),
    webName: f.webName.trim(),
    airportName: f.airportName.trim() || null,
    domain: f.domain.trim(),
    legalName: f.legalName.trim(),
    email: f.email.trim(),
    type: f.type,
    title: f.title.trim() || null,
    metaDescription: f.metaDescription.trim() || null,
    logo: f.logo.trim() || null,
    reviews: f.reviews.trim() || null,
    introduction: f.introduction || null,
    customerService: f.customerService.trim() || null,
    footer: f.footer.trim() || null,
    termsConditions: f.termsConditions || null,
    privacyPolicy: f.privacyPolicy || null,
    contactUs: f.contactUs || null,
    whyChoose: f.whyChoose || null,
    headerColor: f.headerColor.trim(),
    footerColor: f.footerColor.trim(),
    googleAnalyticsId: f.googleAnalyticsId.trim() || null,
    googleAdwordsId: f.googleAdwordsId.trim() || null,
    googleConversionEventId: f.googleConversionEventId.trim() || null,
    secretKey: f.secretKey.trim() || undefined,
    clearSecretKey: f.clearSecretKey || undefined,
    publisherKey: f.publisherKey.trim(),
    cur: f.cur.trim(),
    paymentRedirection: f.paymentRedirection.trim()
  };
}

const Field = ({ label, children, className = "" }) => (
  <label className={`block min-w-0 ${className}`}>
    <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
    {children}
  </label>
);

export const WebsiteFormPage = () => {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const { token } = useAuth();

  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  /** Sibling domains for the Payment Redirection dropdown (reference `websites/edit.php` populates from `tbl_websites`). */
  const [siblingDomains, setSiblingDomains] = useState([]);

  const load = useCallback(async () => {
    if (isNew) {
      setForm(emptyForm);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await api.request(`/websites/${id}`, {}, token);
      setForm(apiToForm(res.data));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id, isNew, token]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.request("/websites?page=1&limit=100", {}, token);
        if (cancelled) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        const domains = list
          .map((w) => String(w?.domain || "").trim())
          .filter(Boolean);
        setSiblingDomains(Array.from(new Set(domains)));
      } catch {
        if (!cancelled) setSiblingDomains([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const set = (key) => (e) => {
    const v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: v }));
  };

  const setHtml = (key) => (html) => setForm((f) => ({ ...f, [key]: html }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    const body = formToPayload(form);
    try {
      if (isNew) {
        await api.request("/websites", { method: "POST", body: JSON.stringify(body) }, token);
      } else {
        await api.request(`/websites/${id}`, { method: "PATCH", body: JSON.stringify(body) }, token);
      }
      navigate("/admin/websites");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <Spinner label={isNew ? "Preparing form…" : "Loading domain…"} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="text-xl font-semibold text-slate-900 md:text-2xl">
          {isNew ? "Add domain" : "Edit domain"}
        </h1>
        <nav className="text-sm text-slate-500" aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center justify-end gap-1">
            <li>
              <Link to="/admin/dashboard" className="text-brand-800 hover:underline">
                Home
              </Link>
            </li>
            <li aria-hidden className="text-slate-400">
              &gt;
            </li>
            <li>
              <Link to="/admin/websites" className="text-brand-800 hover:underline">
                Domains
              </Link>
            </li>
            <li aria-hidden className="text-slate-400">
              &gt;
            </li>
            <li className="font-medium text-slate-700">{isNew ? "Add domain" : `Edit #${id}`}</li>
          </ol>
        </nav>
      </div>

      {error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
          {error}
        </p>
      ) : null}

      <form className="card space-y-6 p-4 sm:p-6" onSubmit={onSubmit}>
        {/* Row 1: Short code | Airport name | Web name (reference proportions) */}
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-12">
          <Field label="Short code *" className="md:col-span-2">
            <input className="input" required value={form.shortCode} onChange={set("shortCode")} maxLength={25} />
          </Field>
          <Field label="Airport name" className="md:col-span-4">
            <input className="input" value={form.airportName} onChange={set("airportName")} maxLength={100} />
          </Field>
          <Field label="Web name *" className="md:col-span-6">
            <input className="input" required value={form.webName} onChange={set("webName")} maxLength={100} />
          </Field>
        </div>

        {/* Row 2: Domain | Legal name (reference-app: `tbl_websites.code` is auto-mirrored from short_code) */}
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-12">
          <Field label="Domain *" className="md:col-span-6">
            <input
              className="input font-mono text-sm"
              required
              value={form.domain}
              onChange={set("domain")}
              maxLength={100}
              placeholder="e.g. parking.example.com"
            />
          </Field>
          <Field label="Legal name *" className="md:col-span-6">
            <input className="input" required value={form.legalName} onChange={set("legalName")} maxLength={100} />
          </Field>
        </div>

        {/* Row 3: Email | Type */}
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-12">
          <Field label="Email *" className="md:col-span-6">
            <input className="input" type="email" required value={form.email} onChange={set("email")} maxLength={100} />
          </Field>
          <Field label="Type *" className="md:col-span-6">
            <select className="input" value={form.type} onChange={set("type")}>
              <option value="AIRPORT">Airport</option>
              <option value="PORT">Port</option>
            </select>
          </Field>
        </div>

        {/* Row 4: Title | Logo | Reviews */}
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-12">
          <Field label="Page title (H1 / browser tab)" className="md:col-span-12">
            <input className="input" value={form.title} onChange={set("title")} maxLength={255} />
          </Field>
          <Field label="Meta description (SEO)" className="md:col-span-12">
            <textarea
              className="input min-h-[72px] text-sm"
              value={form.metaDescription}
              onChange={set("metaDescription")}
              maxLength={320}
              placeholder="Shown in Google results — up to 320 characters."
            />
          </Field>
          <div className="md:col-span-3">
            <WebsiteImageField variant="logo" label="Logo" value={form.logo} onChange={set("logo")} token={token} />
          </div>
          <div className="md:col-span-4">
            <WebsiteImageField
              variant="reviews"
              label="Reviews"
              value={form.reviews}
              onChange={set("reviews")}
              token={token}
            />
          </div>
        </div>

        {/* Row 5–8: colours, analytics pairs, customer service + conversion, currency + footer */}
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-12">
          <Field label="Header color *" className="md:col-span-6">
            <ColorHexInput required value={form.headerColor} onChange={set("headerColor")} placeholder="#0F172A" />
          </Field>
          <Field label="Footer color *" className="md:col-span-6">
            <ColorHexInput required value={form.footerColor} onChange={set("footerColor")} placeholder="#06B6D4" />
          </Field>
          <Field label="Google Analytics ID" className="md:col-span-6">
            <input className="input" value={form.googleAnalyticsId} onChange={set("googleAnalyticsId")} maxLength={255} />
          </Field>
          <Field label="Google Adwords ID" className="md:col-span-6">
            <input className="input" value={form.googleAdwordsId} onChange={set("googleAdwordsId")} maxLength={255} />
          </Field>
          <Field label="Google conversion event ID" className="md:col-span-6">
            <input
              className="input"
              value={form.googleConversionEventId}
              onChange={set("googleConversionEventId")}
              maxLength={255}
            />
          </Field>
          <Field label="Customer service #" className="md:col-span-6">
            <input className="input" value={form.customerService} onChange={set("customerService")} maxLength={25} />
          </Field>
          <Field label="Currency *" className="md:col-span-6">
            <input className="input" required value={form.cur} onChange={set("cur")} maxLength={100} placeholder="GBP" />
          </Field>
          <Field label="Footer" className="md:col-span-6">
            <input className="input" value={form.footer} onChange={set("footer")} maxLength={255} />
          </Field>
        </div>

        <div className="border-t border-slate-100 pt-6">
          <div className="space-y-4">
            <Field label="Secret key">
              <textarea
                className="input min-h-[80px] font-mono text-xs"
                value={form.secretKey}
                onChange={set("secretKey")}
                disabled={form.clearSecretKey}
                placeholder={
                  form.stripeSecretConfigured
                    ? "A secret key is saved. Leave blank to keep it, or paste a new key to replace it."
                    : "Stripe secret key (live or test)"
                }
                autoComplete="off"
              />
              {form.stripeSecretConfigured && (
                <label className="mt-2 flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.clearSecretKey}
                    onChange={set("clearSecretKey")}
                    className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
                  />
                  <span className="text-sm text-slate-700">Remove the saved secret key</span>
                </label>
              )}
            </Field>
            <Field label="Publisher key *">
              <input
                className="input font-mono text-sm"
                required
                value={form.publisherKey}
                onChange={set("publisherKey")}
                maxLength={255}
                placeholder="Stripe publishable key"
              />
            </Field>
            <Field label="Payment redirection *">
              <select
                className="input"
                required
                value={form.paymentRedirection}
                onChange={set("paymentRedirection")}
              >
                <option value="self">Self</option>
                {siblingDomains
                  .filter((d) => d.toLowerCase() !== form.domain.trim().toLowerCase())
                  .map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                {form.paymentRedirection &&
                form.paymentRedirection !== "self" &&
                !siblingDomains.some(
                  (d) => d.toLowerCase() === form.paymentRedirection.toLowerCase()
                ) ? (
                  <option value={form.paymentRedirection}>{form.paymentRedirection}</option>
                ) : null}
              </select>
            </Field>
            <RichTextField
              label="Introduction"
              value={form.introduction}
              onChange={setHtml("introduction")}
              minEditorHeight={240}
            />
          </div>
        </div>

        <div className="border-t border-slate-200 pt-6">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Additional page content</h2>
          <div className="space-y-6">
            <RichTextField
              label="Terms and conditions"
              value={form.termsConditions}
              onChange={setHtml("termsConditions")}
              minEditorHeight={200}
            />
            <RichTextField
              label="Privacy policy"
              value={form.privacyPolicy}
              onChange={setHtml("privacyPolicy")}
              minEditorHeight={200}
            />
            <RichTextField
              label="Why choose"
              value={form.whyChoose}
              onChange={setHtml("whyChoose")}
              minEditorHeight={200}
            />
            <RichTextField
              label="Contact us"
              value={form.contactUs}
              onChange={setHtml("contactUs")}
              minEditorHeight={180}
            />
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
          <Link to="/admin/websites" className="btn-secondary">
            Cancel
          </Link>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Saving…" : isNew ? "Create domain" : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
};
