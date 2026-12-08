import { useEffect, useState } from "react";
import { usePublicWebsiteConfig, pathWithPublicSiteQuery } from "../../hooks/usePublicWebsiteConfig.js";
import { PublicSiteChrome, PublicSiteRoot } from "./PublicSiteChrome.jsx";
import { api } from "../../services/api.js";
import "../../styles/publicBookingReference.css";
import { sanitizeHtml } from "../../utils/sanitizeHtml.js";

const ENQUIRY_TYPES = [
  "General Enquiry",
  "Booking Amendment Needed",
  "Resend My Booking Confirmation",
  "Cancellation"
];

const TITLE_OPTIONS = ["Mr", "Mrs", "Miss", "Ms"];

/** Legacy `contact.php` — `contact_us` HTML plus enquiry form → `send_contact_us`. */
export function PublicContactPage() {
  const { publicSite, configReady, searchSuffix, domainOverride, websiteIdOverride } = usePublicWebsiteConfig();
  const [menuOpen, setMenuOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [enquiryType, setEnquiryType] = useState("");
  const [bookingRef, setBookingRef] = useState("");
  const [title, setTitle] = useState("Mr");
  const [firstName, setFirstName] = useState("");
  const [surname, setSurname] = useState("");
  const [email, setEmail] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [enquiry, setEnquiry] = useState("");

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  useEffect(() => {
    const t = publicSite?.siteName?.trim();
    document.title = t ? `${t} — Contact us` : "Contact us";
  }, [publicSite]);

  const contactHtml = (publicSite?.contactUs || "").trim();

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!enquiryType) {
      setError("Please choose an enquiry type.");
      return;
    }
    const host = (domainOverride || window.location.hostname || "").trim().toLowerCase() || "localhost";
    const websiteId =
      publicSite?.id != null && Number(publicSite.id) > 0 ? Number(publicSite.id) : null;
    const payload = {
      ...(websiteId != null ? { websiteId } : { domain: host }),
      enquiryType,
      title,
      firstName,
      surname,
      email,
      contactNumber,
      bookingRef: bookingRef.trim(),
      enquiry: enquiry.trim(),
      websiteName: publicSite?.siteName || ""
    };

    setSubmitting(true);
    try {
      const res = await api.request("/website/contact-enquiry", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      setMessage(res.message || "Email successfully sent.");
      setEnquiryType("");
      setBookingRef("");
      setFirstName("");
      setSurname("");
      setEmail("");
      setContactNumber("");
      setEnquiry("");
    } catch (err) {
      setError(err?.message || "Failed to send.");
    } finally {
      setSubmitting(false);
    }
  };

  const homeTo = pathWithPublicSiteQuery("/", searchSuffix);

  return (
    <PublicSiteRoot publicSite={publicSite}>
      <PublicSiteChrome
        publicSite={publicSite}
        menuOpen={menuOpen}
        setMenuOpen={setMenuOpen}
        searchSuffix={searchSuffix}
      >
        <section className="ref-page-shell">
          <a href={homeTo} className="ref-page-back">
            ← Back to booking
          </a>
          <div className="ref-page-card">
            <h1 className="ref-page-title">Contact us</h1>
            <p className="ref-page-subtitle">We&apos;re here to help with bookings, amendments, and general enquiries.</p>

            {contactHtml ? (
              <div
                className="contact-us-info ref-page-prose mb-8 text-slate-700 [&_a]:text-[var(--ref-primary)] [&_a]:underline [&_img]:max-w-full [&_p]:mb-3 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(contactHtml) }}
              />
            ) : null}

            {message ? (
              <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" role="status">
                {message}
              </p>
            ) : null}
            {error ? (
              <p className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
                {error}
              </p>
            ) : null}

            {!configReady ? (
              <p className="text-sm text-slate-500">Loading…</p>
            ) : (
              <form className="mt-2 space-y-4" onSubmit={submit}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm">
                    <span className="ref-field-label">Enquiry type</span>
                    <select
                      className="ref-input mt-1 w-full"
                      value={enquiryType}
                      onChange={(e) => setEnquiryType(e.target.value)}
                      required
                    >
                      <option value="" disabled>
                        What is your enquiry concerning?
                      </option>
                      {ENQUIRY_TYPES.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm">
                    <span className="ref-field-label">Booking reference (if known)</span>
                    <input
                      className="ref-input mt-1 w-full"
                      value={bookingRef}
                      onChange={(e) => setBookingRef(e.target.value)}
                    />
                  </label>
                </div>
                <div className="grid gap-4 sm:grid-cols-[minmax(5.5rem,7rem)_1fr_1fr]">
                  <label className="block text-sm">
                    <span className="ref-field-label">Title</span>
                    <select className="ref-input mt-1 w-full" value={title} onChange={(e) => setTitle(e.target.value)}>
                      {TITLE_OPTIONS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm">
                    <span className="ref-field-label">First name</span>
                    <input
                      className="ref-input mt-1 w-full"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      required
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="ref-field-label">Surname</span>
                    <input
                      className="ref-input mt-1 w-full"
                      value={surname}
                      onChange={(e) => setSurname(e.target.value)}
                      required
                    />
                  </label>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm">
                    <span className="ref-field-label">Email</span>
                    <input
                      type="email"
                      className="ref-input mt-1 w-full"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="ref-field-label">Contact number</span>
                    <input
                      className="ref-input mt-1 w-full"
                      value={contactNumber}
                      onChange={(e) => setContactNumber(e.target.value)}
                      required
                    />
                  </label>
                </div>
                <label className="block text-sm">
                  <span className="ref-field-label">Enquiry</span>
                  <textarea
                    className="ref-input mt-1 min-h-[6rem] w-full py-2"
                    value={enquiry}
                    onChange={(e) => setEnquiry(e.target.value)}
                    rows={4}
                  />
                </label>
                <button type="submit" className="ref-btn-primary" disabled={submitting}>
                  {submitting ? "Sending…" : "Send enquiry"}
                </button>
              </form>
            )}
          </div>
        </section>
      </PublicSiteChrome>
    </PublicSiteRoot>
  );
}
