import { Mail, Menu, Phone, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { websiteAssetUrl } from "../../services/api.js";
import { pathWithPublicSiteQuery } from "../../hooks/usePublicWebsiteConfig.js";
import { PublicGoogleTags } from "./PublicGoogleTags.jsx";
import { PublicTawkChat } from "./PublicTawkChat.jsx";
import { sanitizeHtml } from "../../utils/sanitizeHtml.js";

const NAV_LINKS = [
  { path: "/", label: "Book parking" },
  { path: "/contact", label: "Contact" },
  { path: "/terms-and-conditions", label: "Terms" },
  { path: "/privacy", label: "Privacy" }
];

/**
 * Shared chrome for the public booking site: header, mobile nav, footer.
 */
export function PublicSiteChrome({ publicSite, menuOpen, setMenuOpen, searchSuffix, children }) {
  const location = useLocation();
  const theme = publicSite?.theme || { primaryColor: "#0F172A", accentColor: "#0e7490" };
  const siteName = publicSite?.siteName?.trim() || "Airport Parking";
  const logoSrc = websiteAssetUrl(publicSite?.logo);
  const supportPhone = publicSite?.supportPhone?.trim() || "";
  const supportEmail = publicSite?.supportEmail?.trim() || "";
  const footerSnippet = publicSite?.footerSnippet?.trim() || "";

  const to = (path) => pathWithPublicSiteQuery(path, searchSuffix);

  const isActive = (path) => {
    if (path === "/") return location.pathname === "/";
    return location.pathname.startsWith(path);
  };

  return (
    <>
      <div
        className={`ref-overlay-backdrop ${menuOpen ? "ref-overlay-backdrop--open" : ""}`}
        aria-hidden={!menuOpen}
        onClick={() => setMenuOpen(false)}
      />

      <aside
        className={`ref-overlay-nav ${menuOpen ? "ref-overlay-open" : ""}`}
        aria-hidden={!menuOpen}
        id="ref-main-menu"
      >
        <div className="ref-overlay-header">
          <span className="ref-overlay-title">{siteName}</span>
          <button
            type="button"
            className="ref-overlay-close"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <nav className="ref-overlay-inner" aria-label="Site">
          {NAV_LINKS.map(({ path, label }) => (
            <Link
              key={path}
              to={to(path)}
              className={isActive(path) ? "ref-overlay-link ref-overlay-link--active" : "ref-overlay-link"}
              onClick={() => setMenuOpen(false)}
            >
              {label}
            </Link>
          ))}
        </nav>
        {supportPhone || supportEmail ? (
          <div className="ref-overlay-contact">
            {supportPhone ? (
              <a href={`tel:${supportPhone.replace(/\s/g, "")}`} className="ref-overlay-contact-link">
                <Phone className="h-4 w-4 shrink-0" aria-hidden />
                {supportPhone}
              </a>
            ) : null}
            {supportEmail ? (
              <a href={`mailto:${supportEmail}`} className="ref-overlay-contact-link">
                <Mail className="h-4 w-4 shrink-0" aria-hidden />
                {supportEmail}
              </a>
            ) : null}
          </div>
        ) : null}
      </aside>

      <header className="ref-top-nav">
        <div className="ref-top-nav-inner">
          <div className="ref-logo">
            <Link to={to("/")} className="inline-block" onClick={() => setMenuOpen(false)}>
              {logoSrc ? (
                <img src={logoSrc} alt={siteName} decoding="async" fetchPriority="high" />
              ) : (
                <span className="ref-logo-text">{siteName}</span>
              )}
            </Link>
          </div>

          <nav className="ref-desktop-nav" aria-label="Main">
            {NAV_LINKS.map(({ path, label }) => (
              <Link
                key={path}
                to={to(path)}
                className={isActive(path) ? "ref-desktop-nav-link ref-desktop-nav-link--active" : "ref-desktop-nav-link"}
              >
                {label}
              </Link>
            ))}
          </nav>

          <div className="ref-top-nav-actions">
            {supportPhone ? (
              <a href={`tel:${supportPhone.replace(/\s/g, "")}`} className="ref-support-pill">
                <Phone className="h-4 w-4 shrink-0" aria-hidden />
                <span className="ref-support-pill-label">
                  <span className="ref-support-pill-caption">Customer service</span>
                  <span className="ref-support-pill-number">{supportPhone}</span>
                </span>
              </a>
            ) : null}
            <button
              type="button"
              className="ref-menu-btn"
              aria-expanded={menuOpen}
              aria-controls="ref-main-menu"
              aria-label="Open menu"
              onClick={() => setMenuOpen(true)}
            >
              <Menu className="h-6 w-6" aria-hidden />
            </button>
          </div>
        </div>
      </header>

      <main className="ref-main">{children}</main>

      <footer className="ref-footer" style={{ backgroundColor: theme.accentColor }}>
        <div className="ref-footer-inner">
          <div className="ref-footer-top">
            <div className="ref-footer-brand">
              <Link to={to("/")} className="ref-footer-logo-link" onClick={() => setMenuOpen(false)}>
                {logoSrc ? (
                  <span className="ref-footer-logo-wrap">
                    <img src={logoSrc} alt={siteName} className="ref-footer-logo" />
                  </span>
                ) : (
                  <span className="ref-footer-site-name">{siteName}</span>
                )}
              </Link>
            </div>
            <nav className="ref-footer-nav" aria-label="Footer">
              <Link to={to("/")}>Book parking</Link>
              <Link to={to("/park-and-ride")}>Park and ride</Link>
              <Link to={to("/meet-and-greet")}>Meet and greet</Link>
              <Link to={to("/faq")}>FAQ</Link>
              <Link to={to("/contact")}>Contact us</Link>
              <Link to={to("/terms-and-conditions")}>Terms &amp; Conditions</Link>
              <Link to={to("/privacy")}>Privacy Policy</Link>
            </nav>
          </div>
          <div className="ref-footer-bottom">
            {footerSnippet ? (
              <div
                className="ref-footer-html [&_a]:text-white [&_a]:underline [&_p]:m-0 [&_p]:text-white/85"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(footerSnippet) }}
              />
            ) : (
              <p className="ref-footer-copy">
                © {new Date().getFullYear()} {siteName}. All rights reserved.
              </p>
            )}
          </div>
        </div>
      </footer>
    </>
  );
}

/** Outer wrapper + CSS variables (matches public booking root). */
export function PublicSiteRoot({ publicSite, children }) {
  const theme = publicSite?.theme || { primaryColor: "#0F172A", accentColor: "#0e7490" };
  return (
    <div
      className="ref-public-booking min-h-screen bg-slate-50 text-slate-700"
      style={{
        ["--ref-primary"]: theme.primaryColor,
        ["--ref-footer-bg"]: theme.accentColor
      }}
    >
      {publicSite ? <PublicGoogleTags publicSite={publicSite} /> : null}
      <PublicTawkChat />
      {children}
    </div>
  );
}
