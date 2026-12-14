import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { usePublicWebsiteConfig, pathWithPublicSiteQuery } from "../../hooks/usePublicWebsiteConfig.js";
import { usePublicSeo } from "../../hooks/usePublicSeo.js";
import { PublicSiteChrome, PublicSiteRoot } from "./PublicSiteChrome.jsx";
import "../../styles/publicBookingReference.css";
import { sanitizeHtml } from "../../utils/sanitizeHtml.js";

/** Legacy `terms-and-conditions.php` — full page of `terms_conditions` HTML. */
export function PublicTermsPage() {
  const { publicSite, searchSuffix } = usePublicWebsiteConfig();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  usePublicSeo({ publicSite, pageTitle: "Terms & Conditions", canonicalPath: "/terms-and-conditions" });

  const html =
    (publicSite?.termsConditions || "").trim() ||
    '<p class="text-slate-500">No terms and conditions have been configured for this website.</p>';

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
          <Link to={homeTo} className="ref-page-back">
            ← Back to booking
          </Link>
          <div className="ref-page-card">
            <h1 className="ref-page-title">Terms &amp; Conditions</h1>
            <p className="ref-page-subtitle">{publicSite?.siteName?.trim() || "Booking terms"}</p>
            <div
              className="privacy-content ref-page-prose text-slate-700 [&_a]:text-[var(--ref-primary)] [&_a]:underline [&_img]:max-w-full [&_p]:mb-3 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }}
            />
          </div>
        </section>
      </PublicSiteChrome>
    </PublicSiteRoot>
  );
}
