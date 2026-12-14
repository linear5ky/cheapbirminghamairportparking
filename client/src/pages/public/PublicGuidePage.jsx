import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { usePublicWebsiteConfig, pathWithPublicSiteQuery } from "../../hooks/usePublicWebsiteConfig.js";
import { usePublicSeo } from "../../hooks/usePublicSeo.js";
import { PublicSiteChrome, PublicSiteRoot } from "./PublicSiteChrome.jsx";
import "../../styles/publicBookingReference.css";

function GuideLayout({ publicSite, menuOpen, setMenuOpen, searchSuffix, title }) {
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
            <h1 className="ref-page-title">{title}</h1>
          </div>
        </section>
      </PublicSiteChrome>
    </PublicSiteRoot>
  );
}

function useGuideChrome() {
  const config = usePublicWebsiteConfig();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);
  return { ...config, menuOpen, setMenuOpen };
}

export function PublicMeetAndGreetPage() {
  const { publicSite, searchSuffix, menuOpen, setMenuOpen } = useGuideChrome();
  usePublicSeo({
    publicSite,
    pageTitle: "Meet and greet",
    canonicalPath: "/meet-and-greet"
  });

  return (
    <GuideLayout
      publicSite={publicSite}
      menuOpen={menuOpen}
      setMenuOpen={setMenuOpen}
      searchSuffix={searchSuffix}
      title="Meet and greet"
    />
  );
}

export function PublicFaqPage() {
  const { publicSite, searchSuffix, menuOpen, setMenuOpen } = useGuideChrome();
  usePublicSeo({
    publicSite,
    pageTitle: "Parking FAQ",
    canonicalPath: "/faq"
  });

  return (
    <GuideLayout
      publicSite={publicSite}
      menuOpen={menuOpen}
      setMenuOpen={setMenuOpen}
      searchSuffix={searchSuffix}
      title="Parking FAQ"
    />
  );
}
