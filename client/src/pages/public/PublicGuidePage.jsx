import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { usePublicWebsiteConfig, pathWithPublicSiteQuery } from "../../hooks/usePublicWebsiteConfig.js";
import { usePublicSeo } from "../../hooks/usePublicSeo.js";
import { PublicSiteChrome, PublicSiteRoot } from "./PublicSiteChrome.jsx";
import "../../styles/publicBookingReference.css";

const RELATED = [
  { path: "/park-and-ride", label: "Park and ride" },
  { path: "/meet-and-greet", label: "Meet and greet" },
  { path: "/faq", label: "Parking FAQ" }
];

function GuideLayout({ publicSite, menuOpen, setMenuOpen, searchSuffix, title, lede, children }) {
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
            <p className="ref-page-subtitle">{lede}</p>
            <div className="ref-page-prose space-y-4 text-slate-700 [&_a]:text-[var(--ref-primary)] [&_a]:underline [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-slate-900 [&_p]:mb-3">
              {children}
            </div>
            <nav className="mt-8 flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium" aria-label="Related guides">
              <Link to={homeTo}>Book parking</Link>
              {RELATED.filter((item) => item.label !== title).map((item) => (
                <Link key={item.path} to={pathWithPublicSiteQuery(item.path, searchSuffix)}>
                  {item.label}
                </Link>
              ))}
            </nav>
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

export function PublicParkAndRidePage() {
  const { publicSite, searchSuffix, menuOpen, setMenuOpen } = useGuideChrome();
  usePublicSeo({
    publicSite,
    pageTitle: "Park and ride",
    description:
      "How Birmingham Airport park and ride works: off-site car parks, shuttle transfers to BHX, and what to check before you book a stay.",
    canonicalPath: "/park-and-ride"
  });

  return (
    <GuideLayout
      publicSite={publicSite}
      menuOpen={menuOpen}
      setMenuOpen={setMenuOpen}
      searchSuffix={searchSuffix}
      title="Park and ride"
      lede="Off-airport parking for Birmingham Airport (BHX), with a shuttle to the terminal."
    >
      <p>
        Park and ride is the usual choice for a week at Birmingham Airport. You leave the car at a car park away from
        the terminal, and a shuttle takes you to departures. The daily rate is generally lower than parking next to the
        terminal, and the longer the trip, the more that gap matters.
      </p>
      <h2>How the transfer works</h2>
      <p>
        After you park, you wait at the car park for the shuttle. At BHX most off-site parks quote a transfer of about
        5 to 20 minutes, depending on the site and traffic on the A45. The bus runs on a timetable or on demand. On the
        way home you call the park, or wait at the arrivals pickup point named on your confirmation, and the shuttle
        brings you back to the car.
      </p>
      <p>
        Check two things before you pay. The first is the transfer time printed on the quote, not a generic “close to
        the airport” line. The second is whether you keep your keys. Some parks park the car for you and hold the keys.
        Others let you lock the car and take the keys onto the plane. If you want the keys with you, filter for that
        before you book.
      </p>
      <h2>When park and ride is the better booking</h2>
      <p>
        A seven-night holiday is where park and ride usually wins on price. You trade a short bus ride for a lower stay
        cost. It also suits travellers who are happy to add 15 minutes either side of the flight and do not need to be
        dropped at the terminal door.
      </p>
      <p>
        Book the dates in the form on our homepage and compare the live park and ride prices for those times. Quotes
        move with demand, especially school holidays and early-morning departures, so a price you saw last month is not
        the price for your dates. Your confirmation should name the car park, the shuttle instructions, and what
        happens if the flight is delayed.
      </p>
      <p>
        If you would rather skip the bus and hand the car over at the terminal, read the{" "}
        <Link to={pathWithPublicSiteQuery("/meet-and-greet", searchSuffix)}>meet and greet</Link> guide. Common
        questions on transfers, delays, and cancellations are on the{" "}
        <Link to={pathWithPublicSiteQuery("/faq", searchSuffix)}>parking FAQ</Link>.
      </p>
    </GuideLayout>
  );
}

export function PublicMeetAndGreetPage() {
  const { publicSite, searchSuffix, menuOpen, setMenuOpen } = useGuideChrome();
  usePublicSeo({
    publicSite,
    pageTitle: "Meet and greet",
    description:
      "How Birmingham Airport meet and greet parking works: where you drop the car at BHX, who parks it, and what to confirm before you book.",
    canonicalPath: "/meet-and-greet"
  });

  return (
    <GuideLayout
      publicSite={publicSite}
      menuOpen={menuOpen}
      setMenuOpen={setMenuOpen}
      searchSuffix={searchSuffix}
      title="Meet and greet"
      lede="Drive to the Birmingham Airport terminal, hand over the keys, and collect the car on your return."
    >
      <p>
        Meet and greet at Birmingham Airport (BHX) means a driver meets you at a set point by the terminal, takes the
        car, and parks it for you. You walk straight into departures. When you land, the car is brought back to an
        agreed pickup point. There is no shuttle bus and no walk from a distant car park.
      </p>
      <h2>What you are paying for</h2>
      <p>
        The higher price is the transfer you no longer make. That is worth it for early flights, tight connections,
        families with a lot of luggage, or anyone who does not want to wait for a bus after a long flight. For a
        week-long trip where saving money matters more than the last ten minutes, park and ride is often cheaper. Run
        both quotes for the same dates before you decide.
      </p>
      <p>
        The confirmation should name the meet point. At BHX that is usually a lane or bay near departures, not the
        short-stay car park barrier. Read it before you leave home. Turning up at the wrong level costs more time than
        the service is supposed to save. Also check whether the price includes the terminal drop-off charge or whether
        that is billed separately.
      </p>
      <h2>Keys, delays, and the return</h2>
      <p>
        You leave the keys with the driver, so choose an operator that states the car is insured while they hold it.
        If the inbound flight is late, the pickup time moves with it. Keep the booking reference and the operator’s
        number in your confirmation email so you can tell them the new landing time. On return, allow a few minutes
        for the car to be brought round. That wait is normal. It is still shorter than a shuttle ride back to an
        off-site park.
      </p>
      <p>
        Compare live meet and greet prices for your dates on the{" "}
        <Link to={pathWithPublicSiteQuery("/", searchSuffix)}>booking page</Link>. For the bus option, see{" "}
        <Link to={pathWithPublicSiteQuery("/park-and-ride", searchSuffix)}>park and ride</Link>.
      </p>
    </GuideLayout>
  );
}

export function PublicFaqPage() {
  const { publicSite, searchSuffix, menuOpen, setMenuOpen } = useGuideChrome();
  usePublicSeo({
    publicSite,
    pageTitle: "Parking FAQ",
    description:
      "Answers to common Birmingham Airport parking questions: park and ride or meet and greet, when to book, flight delays, and how cancellation works.",
    canonicalPath: "/faq"
  });
  const homeTo = pathWithPublicSiteQuery("/", searchSuffix);
  const termsTo = pathWithPublicSiteQuery("/terms-and-conditions", searchSuffix);

  return (
    <GuideLayout
      publicSite={publicSite}
      menuOpen={menuOpen}
      setMenuOpen={setMenuOpen}
      searchSuffix={searchSuffix}
      title="Parking FAQ"
      lede="Short answers for booking parking at Birmingham Airport (BHX)."
    >
      <h2>Which is cheaper, park and ride or meet and greet?</h2>
      <p>
        Park and ride is usually cheaper for stays of several days, because the car park is off the airport and you
        take a shuttle. Meet and greet costs more and drops you at the terminal. The gap changes with dates, so
        compare both on the <Link to={homeTo}>booking page</Link> for your outbound and return times rather than
        relying on a price you saw for a different week.
      </p>
      <h2>How early should I arrive?</h2>
      <p>
        For park and ride, add the quoted shuttle time to the time you already allow for check-in and security. A park
        that says 15 minutes on the quote can take longer in morning traffic. For meet and greet, arrive at the named
        meet point with enough time to hand the car over and walk to the desk. Do not use the short-stay car park as a
        guess. Use the instructions on the confirmation.
      </p>
      <h2>What if my flight is delayed?</h2>
      <p>
        Tell the car park. The number and your booking reference are on the confirmation. Park and ride shuttles still
        need to know when you will be at arrivals. Meet and greet drivers need the new landing time so the car is
        brought to the pickup point when you are there, not when the flight was originally due.
      </p>
      <h2>Can I cancel?</h2>
      <p>
        Cancellation depends on the product you booked. Some stays can be cancelled before the start time. Others
        cannot. The rule for your booking is on the quote and in the{" "}
        <Link to={termsTo}>terms and conditions</Link>. Check it before you pay, especially if your plans are not
        fixed.
      </p>
      <h2>Do I keep my keys?</h2>
      <p>
        It varies by car park. Meet and greet always means the driver keeps the keys while you are away. Some park and
        ride products also park the car for you and hold the keys. Others let you lock the car and take the keys with
        you. The product name and the quote should say which one you are buying.
      </p>
      <h2>When should I book?</h2>
      <p>
        Book when you know the flights. School holidays, bank holidays, and early Monday departures sell through the
        cheaper parks first. A search close to the day of travel still works, but the choice is smaller and the price
        is often higher. Search your real dates. A sample week is not your quote.
      </p>
      <p>
        More detail is on the{" "}
        <Link to={pathWithPublicSiteQuery("/park-and-ride", searchSuffix)}>park and ride</Link> and{" "}
        <Link to={pathWithPublicSiteQuery("/meet-and-greet", searchSuffix)}>meet and greet</Link> pages.
      </p>
    </GuideLayout>
  );
}
