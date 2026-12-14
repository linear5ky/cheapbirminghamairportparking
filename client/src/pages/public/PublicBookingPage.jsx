import {
  Calendar,
  CalendarCheck,
  CalendarDays,
  Car,
  CheckCircle2,
  Clock,
  CreditCard,
  Headphones,
  Info,
  Lock,
  MapPin,
  Plane,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  TriangleAlert,
  User,
  Wallet
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { usePublicWebsiteConfig, pathWithPublicSiteQuery } from "../../hooks/usePublicWebsiteConfig.js";
import { usePublicSeo } from "../../hooks/usePublicSeo.js";
import { PublicSiteChrome, PublicSiteRoot } from "./PublicSiteChrome.jsx";
import { DateField } from "../../components/DateField.jsx";
import { StripeCheckout } from "../../components/StripeCheckout.jsx";
import { API_BASE_URL, api, websiteAssetUrl } from "../../services/api.js";
import "../../styles/publicBookingReference.css";
import { sanitizeHtml } from "../../utils/sanitizeHtml.js";

/** Airport / parking hero (Unsplash); replace with your own asset in `public/` if preferred */
const HERO_IMAGE =
  "https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=1920&q=75";

function hexToRgba(hex, alpha) {
  if (!hex || typeof hex !== "string") return `rgba(20, 149, 37, ${alpha})`;
  let h = hex.replace("#", "").trim();
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (h.length !== 6 || Number.isNaN(parseInt(h, 16))) return `rgba(20, 149, 37, ${alpha})`;
  const n = parseInt(h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

function buildHalfHourTimeOptions() {
  const out = [];
  for (let h = 0; h < 24; h++) {
    for (const m of [0, 30]) {
      const value = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      const h12 = h % 12 === 0 ? 12 : h % 12;
      const ampm = h < 12 ? "am" : "pm";
      const label = `${h12}:${m === 0 ? "00" : "30"} ${ampm}`;
      out.push({ value, label });
    }
  }
  return out;
}

const HALF_HOUR_TIME_OPTIONS = buildHalfHourTimeOptions();

function localDateTimeToIso(dateStr, timeStr) {
  if (!dateStr || typeof dateStr !== "string") return null;
  const parts = dateStr.split("-").map((x) => parseInt(x, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [y, mo, d] = parts;
  const [hh = 0, mm = 0] = (timeStr && typeof timeStr === "string" ? timeStr : "00:00")
    .split(":")
    .map((x) => parseInt(x, 10));
  const local = new Date(y, mo - 1, d, Number.isFinite(hh) ? hh : 0, Number.isFinite(mm) ? mm : 0, 0, 0);
  return local.toISOString();
}

function isDepartureWithinHours(dateStr, timeStr, hours) {
  const iso = localDateTimeToIso(dateStr, timeStr);
  if (!iso) return false;
  const dep = new Date(iso).getTime();
  return dep <= Date.now() + hours * 3600000;
}

function formatTime12(timeStr) {
  const [h = 0, m = 0] = (timeStr || "00:00").split(":").map((x) => parseInt(x, 10));
  const ampm = h < 12 ? "am" : "pm";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}

function formatUkDate(dateStr) {
  if (!dateStr) return "";
  const [y, mo, d] = dateStr.split("-");
  if (!y || !mo || !d) return dateStr;
  return `${d}/${mo}/${y}`;
}

function toLocalYmd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** `ymd` must be `YYYY-MM-DD`; returns that calendar date plus `days` in local time. */
function addDaysToYmd(ymd, days) {
  const parts = String(ymd || "")
    .split("-")
    .map((x) => parseInt(x, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return ymd;
  const [y, mo, d] = parts;
  const dt = new Date(y, mo - 1, d);
  if (Number.isNaN(dt.getTime())) return ymd;
  dt.setDate(dt.getDate() + days);
  return toLocalYmd(dt);
}

/** Parking from = today (local), collecting = same day + 7 (local). */
function defaultDateRangeFields() {
  const from = new Date();
  const until = new Date(from);
  until.setDate(until.getDate() + 7);
  return { departureAt: toLocalYmd(from), returnAt: toLocalYmd(until) };
}

const TERMINAL_OPTIONS = [
  "Terminal 1",
  "Terminal 2",
  "Terminal 3",
  "Terminal 4",
  "Terminal 5",
  "Other / TBC"
];

const initialForm = {
  firstName: "",
  surname: "",
  email: "",
  phone: "",
  vehicleReg: "",
  vehicleMake: "",
  vehicleModel: "",
  vehicleColour: "",
  departureTerminal: "",
  returnTerminal: "",
  departureFlightNumber: "",
  returnFlightNumber: "",
  departureAt: "",
  returnAt: "",
  /** Reference `public/south/index.php`: first `<option value="0000">` for arrival / return. */
  departureTime: "00:00",
  returnTime: "00:00",
  productId: "",
  passengers: 1,
  promoCode: "",
  marketingOptOut: false
};

function createFreshBookingForm() {
  return { ...initialForm, ...defaultDateRangeFields() };
}

function parkingTypeLabel(v) {
  const m = {
    "meet-and-greet": "Meet and Greet",
    "park-and-ride": "Park & Ride",
    "self-park": "Self Park",
    station: "Station",
    "park-and-stroll": "Park & Stroll"
  };
  return m[v] || (v ? String(v).replace(/-/g, " ") : "Parking");
}

function clampPct(n) {
  const x = Number(n);
  if (Number.isNaN(x)) return 0;
  return Math.min(100, Math.max(0, Math.round(x)));
}

function formatLocaleDateTime(dateStr, timeStr) {
  const iso = localDateTimeToIso(dateStr, timeStr);
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date(iso));
}

/** Higher = relatively better value vs other products (0–100). */
function priceValueScoresById(products) {
  const rates = products.map((p) => Number(p.dailyRate) || 0);
  const minR = Math.min(...rates, 0);
  const maxR = Math.max(...rates, 0);
  const out = {};
  for (const p of products) {
    const r = Number(p.dailyRate) || 0;
    out[p._id] =
      maxR <= minR ? 80 : clampPct(100 - ((r - minR) / (maxR - minR)) * 100);
  }
  return out;
}

function getProductFeatureBullets(product) {
  const type = parkingTypeLabel(product.parkingType);
  const rows = [{ Icon: Car, text: type }];
  const loc = (product.location || "").trim();
  if (product.parkingType === "meet-and-greet") {
    rows.push({ Icon: MapPin, text: loc || "Valet parking" });
  } else if (loc) {
    rows.push({ Icon: MapPin, text: loc.length > 72 ? `${loc.slice(0, 72)}…` : loc });
  } else {
    rows.push({ Icon: MapPin, text: "Airport parking" });
  }
  if (product.parkingType === "meet-and-greet") {
    rows.push({ Icon: CalendarDays, text: "Arrive at the terminal" });
  } else if ((product.transferTime || "").trim()) {
    rows.push({ Icon: CalendarDays, text: `${String(product.transferTime).trim()} transfer` });
  } else {
    rows.push({ Icon: CalendarDays, text: "Flexible arrival times" });
  }
  const cancel = (product.cancellationPolicy || "").trim();
  rows.push({
    Icon: Info,
    text: cancel.length > 100 ? `${cancel.slice(0, 100)}…` : cancel || "Can be cancelled"
  });
  return rows;
}

export const PublicBookingPage = () => {
  const { publicSite, configReady, searchSuffix, domainOverride, websiteIdOverride } = usePublicWebsiteConfig();
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [paymentConfig, setPaymentConfig] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkout, setCheckout] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [form, setForm] = useState(() => createFreshBookingForm());
  const [selectedAddonIds, setSelectedAddonIds] = useState([]);
  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [reviews, setReviews] = useState([]);
  const [reviewForm, setReviewForm] = useState({
    reference: "",
    rating: 5,
    description: ""
  });
  const [menuOpen, setMenuOpen] = useState(false);
  /** dates → parking (product grid) → details (reference “Provide details” + payment). */
  const [bookingPhase, setBookingPhase] = useState("dates");
  const [termsAccepted, setTermsAccepted] = useState(false);
  /** After validating details form, show pay / book section (reference “Proceed to payment”). */
  const [paymentSectionVisible, setPaymentSectionVisible] = useState(false);
  /** Step 2: per-product quote for card price (parking only, no add-ons). */
  const [gridQuotes, setGridQuotes] = useState({});

  const todayYmd = useMemo(() => toLocalYmd(new Date()), []);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  usePublicSeo({ publicSite, canonicalPath: "/" });

  useEffect(() => {
    if (!configReady) return;

    const idStr = (websiteIdOverride || "").trim();
    const host = (domainOverride || window.location.hostname || "").trim().toLowerCase() || "localhost";
    const numericOverride =
      idStr && /^\d+$/.test(idStr) && Number(idStr) > 0 ? Number(idStr) : null;
    const websiteId =
      publicSite?.id != null && Number(publicSite.id) > 0 ? Number(publicSite.id) : numericOverride;

    const isLocalDev =
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "[::1]" ||
      host.endsWith(".localhost");

    const fetchProducts = async () => {
      setLoadingProducts(true);
      try {
        if (websiteId != null) {
          const response = await api.request(
            `/products?activeOnly=true&websiteId=${encodeURIComponent(String(websiteId))}`
          );
          setProducts(response.data);
          return;
        }
        if (!isLocalDev && publicSite == null && numericOverride == null) {
          setProducts([]);
          return;
        }
        const response = await api.request("/products?activeOnly=true");
        setProducts(response.data);
      } catch (err) {
        setError(err.message);
        setProducts([]);
      } finally {
        setLoadingProducts(false);
      }
    };

    fetchProducts();
  }, [configReady, publicSite, domainOverride, websiteIdOverride]);

  useEffect(() => {
    const loadPaymentConfig = async () => {
      try {
        const wid = publicSite?.id;
        const q =
          wid != null && Number(wid) > 0 ? `?websiteId=${encodeURIComponent(String(wid))}` : "";
        const response = await api.request(`/payments/config${q}`);
        setPaymentConfig(response.data);
      } catch {
        setPaymentConfig({ stripeEnabled: false, squareEnabled: false });
      }
    };
    loadPaymentConfig();
  }, [publicSite?.id]);

  useEffect(() => {
    const code =
      publicSite?.shortCode && String(publicSite.shortCode).trim().length >= 2
        ? String(publicSite.shortCode).trim()
        : "default";
    const fetchReviews = async () => {
      try {
        const response = await api.request(`/reviews/public?code=${encodeURIComponent(code)}`);
        setReviews(response.data.slice(0, 3));
      } catch {
        setReviews([]);
      }
    };
    fetchReviews();
  }, [publicSite]);

  const selectedProduct = useMemo(() => products.find((item) => item._id === form.productId), [products, form.productId]);

  const priceValueScores = useMemo(() => priceValueScoresById(products), [products]);

  useEffect(() => {
    if (bookingPhase !== "parking" && bookingPhase !== "details") {
      setGridQuotes({});
      return;
    }
    const depIso = localDateTimeToIso(form.departureAt, form.departureTime);
    const retIso = localDateTimeToIso(form.returnAt, form.returnTime);
    if (!depIso || !retIso || products.length === 0) return;

    let cancelled = false;
    const qs = new URLSearchParams({ departureAt: depIso, returnAt: retIso }).toString();
    setGridQuotes(
      Object.fromEntries(products.map((p) => [p._id, { status: "loading" }]))
    );

    (async () => {
      const settled = await Promise.all(
        products.map(async (p) => {
          try {
            const res = await fetch(`${API_BASE_URL}/products/${p._id}/quote?${qs}`, {
              credentials: "include"
            });
            const body = await res.json().catch(() => ({}));
            if (!res.ok) {
              if (body?.data?.blocked) {
                return {
                  id: p._id,
                  payload: {
                    status: "blocked",
                    reason: body.message || body.data?.reason || "Unavailable",
                    quote: body.data
                  }
                };
              }
              return {
                id: p._id,
                payload: { status: "error", reason: body.message || "Unable to quote" }
              };
            }
            if (body?.data?.blocked) {
              return {
                id: p._id,
                payload: {
                  status: "blocked",
                  reason: body.message || body.data?.reason || "Unavailable",
                  quote: body.data
                }
              };
            }
            return { id: p._id, payload: { status: "ok", quote: body.data } };
          } catch {
            return { id: p._id, payload: { status: "error", reason: "Network error" } };
          }
        })
      );
      if (cancelled) return;
      const next = {};
      for (const row of settled) {
        next[row.id] = row.payload;
      }
      setGridQuotes(next);
    })();

    return () => {
      cancelled = true;
    };
  }, [bookingPhase, products, form.departureAt, form.returnAt, form.departureTime, form.returnTime]);

  useEffect(() => {
    if (bookingPhase === "details" && !form.productId) {
      setBookingPhase("parking");
      setPaymentSectionVisible(false);
    }
  }, [bookingPhase, form.productId]);

  const buildBookingPayload = () => {
    const promo = form.promoCode?.trim();
    const departureAt = localDateTimeToIso(form.departureAt, form.departureTime);
    const returnAt = localDateTimeToIso(form.returnAt, form.returnTime);
    const {
      departureTime: _dt,
      returnTime: _rt,
      firstName: _fn,
      surname: _sn,
      marketingOptOut: _mo,
      ...rest
    } = form;
    const customerName = [form.firstName, form.surname].filter(Boolean).join(" ").trim();
    const wid = publicSite?.id;
    return {
      ...rest,
      customerName,
      passengers: Number(form.passengers),
      departureAt,
      returnAt,
      source: "website",
      ...(promo ? { promoCode: promo.toUpperCase() } : {}),
      ...(selectedAddonIds.length ? { addonIds: [...selectedAddonIds] } : {}),
      ...(form.marketingOptOut ? { notes: "Customer opted out of marketing communications." } : {}),
      ...(wid != null && Number(wid) > 0 ? { websiteId: Number(wid) } : {})
    };
  };

  useEffect(() => {
    if (!selectedProduct?._id || !form.departureAt || !form.returnAt) {
      setQuote(null);
      setQuoteError("");
      setQuoteLoading(false);
      return;
    }

    const depIso = localDateTimeToIso(form.departureAt, form.departureTime);
    const retIso = localDateTimeToIso(form.returnAt, form.returnTime);
    if (!depIso || !retIso) {
      setQuote(null);
      setQuoteError("");
      setQuoteLoading(false);
      return;
    }
    const params = new URLSearchParams({
      departureAt: depIso,
      returnAt: retIso
    });
    if (selectedAddonIds.length) params.set("addonIds", selectedAddonIds.join(","));

    let cancelled = false;
    setQuoteLoading(true);
    setQuoteError("");
    (async () => {
      try {
        const res = await api.request(`/products/${selectedProduct._id}/quote?${params.toString()}`);
        if (!cancelled) {
          setQuote(res.data);
          setQuoteError("");
        }
      } catch (err) {
        if (!cancelled) {
          setQuote(null);
          setQuoteError(err.message || "Unable to price these dates.");
        }
      } finally {
        if (!cancelled) setQuoteLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedProduct, form.departureAt, form.returnAt, form.departureTime, form.returnTime, selectedAddonIds]);

  const activeAddons = useMemo(
    () => (selectedProduct?.addons || []).filter((a) => a.active !== false),
    [selectedProduct]
  );

  const pricingReady = Boolean(
    selectedProduct &&
      form.departureAt &&
      form.returnAt &&
      localDateTimeToIso(form.departureAt, form.departureTime) &&
      localDateTimeToIso(form.returnAt, form.returnTime) &&
      quote &&
      !quoteLoading &&
      !quoteError
  );

  useEffect(() => {
    if (bookingPhase !== "parking" || form.productId || products.length !== 1) return;
    setForm((prev) => ({ ...prev, productId: products[0]._id }));
  }, [bookingPhase, form.productId, products]);

  const toggleAddon = (id) => {
    const sid = String(id);
    setSelectedAddonIds((prev) => (prev.includes(sid) ? prev.filter((x) => x !== sid) : [...prev, sid]));
  };

  const selectParkingProduct = (id) => {
    setSelectedAddonIds([]);
    setForm((prev) => ({ ...prev, productId: id }));
    if (bookingPhase === "parking") {
      setPaymentSectionVisible(false);
      setBookingPhase("details");
      requestAnimationFrame(() => {
        document.getElementById("booking-details-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  };

  const within48Hours = useMemo(
    () => isDepartureWithinHours(form.departureAt, form.departureTime, 48),
    [form.departureAt, form.departureTime]
  );

  const handleProceedToPayment = () => {
    setError("");
    const fn = (form.firstName || "").trim();
    const sn = (form.surname || "").trim();
    if (fn.length < 1 || sn.length < 1) {
      setError("Please enter your first name and surname.");
      return;
    }
    if (!(form.email || "").trim()) {
      setError("Please enter your email address.");
      return;
    }
    if ((form.vehicleReg || "").trim().length < 2) {
      setError("Please enter your car registration.");
      return;
    }
    setPaymentSectionVisible(true);
    requestAnimationFrame(() => {
      document.getElementById("ref-payment-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const parkingLocationHeadline = useMemo(() => {
    const ap = (selectedProduct?.airport || products[0]?.airport || "").trim();
    if (ap) {
      if (ap.toLowerCase().includes("airport")) return `${ap} Parking`;
      return `${ap} Airport Parking`;
    }
    const s = publicSite?.siteName && String(publicSite.siteName).trim();
    return s || "Airport parking";
  }, [selectedProduct, products, publicSite?.siteName]);

  const parkingDatesSummary = useMemo(() => {
    const a = formatLocaleDateTime(form.departureAt, form.departureTime);
    const b = formatLocaleDateTime(form.returnAt, form.returnTime);
    if (!a || !b) return "";
    return `${a}  ·  ${b}`;
  }, [form.departureAt, form.departureTime, form.returnAt, form.returnTime]);

  const handleFindParking = () => {
    setError("");
    setSuccess("");
    setTermsAccepted(true);
    if (!form.departureAt || !form.returnAt) {
      setError("Please choose parking from and collecting car dates.");
      return;
    }
    const depIso = localDateTimeToIso(form.departureAt, form.departureTime);
    const retIso = localDateTimeToIso(form.returnAt, form.returnTime);
    if (!depIso || !retIso) {
      setError("Invalid dates or times.");
      return;
    }
    if (new Date(retIso) <= new Date(depIso)) {
      setError("Collecting car must be after parking from.");
      return;
    }
    setPaymentSectionVisible(false);
    setBookingPhase("parking");
    requestAnimationFrame(() => {
      document.getElementById("booking-parking-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  // Pay on arrival — hidden while only Stripe card checkout is offered.
  // The unauthenticated POST /bookings route this called has been removed (it let anyone create unpaid
  // bookings). Re-enabling pay on arrival needs a new server route with its own abuse controls.
  // const bookWithoutPayment = async (event) => {
  //   event.preventDefault();
  //   setSubmitting(true);
  //   setError("");
  //   setSuccess("");
  //   setCheckout(null);
  //   try {
  //     await api.request("/bookings", {
  //       method: "POST",
  //       body: JSON.stringify(buildBookingPayload())
  //     });
  //     setForm(createFreshBookingForm());
  //     setSelectedAddonIds([]);
  //     setQuote(null);
  //     setBookingPhase("dates");
  //     setPaymentSectionVisible(false);
  //     setTermsAccepted(false);
  //     setSuccess("Booking submitted successfully. Your confirmation will be sent by email.");
  //   } catch (err) {
  //     setError(err.message);
  //   } finally {
  //     setSubmitting(false);
  //   }
  // };

  const startStripeCheckout = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setSuccess("");
    setCheckout(null);
    try {
      const response = await api.request("/payments/stripe/create-intent", {
        method: "POST",
        body: JSON.stringify(buildBookingPayload())
      });
      const data = response.data;
      if (data.externalRedirectUrl) {
        window.location.assign(data.externalRedirectUrl);
        return;
      }
      setCheckout({
        clientSecret: data.clientSecret,
        publishableKey: data.publishableKey,
        bookingRef: data.bookingRef
      });
      setSuccess(`Booking ${data.bookingRef} created. Complete payment below.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const stripeEnabled = Boolean(
    paymentConfig?.stripeEnabled &&
      (paymentConfig?.stripePublishableKey || paymentConfig?.legacyExternalPayment)
  );

  const handlePaymentStepSubmit = (event) => {
    event.preventDefault();
    if (!stripeEnabled) {
      setError("Online card payment is not available for this site. Please contact support.");
      return;
    }
    void startStripeCheckout(event);
  };

  const submitReview = async (event) => {
    event.preventDefault();
    setError("");
    try {
      const websiteCode =
        publicSite?.shortCode && String(publicSite.shortCode).trim().length >= 2
          ? String(publicSite.shortCode).trim()
          : "default";
      await api.request("/reviews/public", {
        method: "POST",
        body: JSON.stringify({
          reference: reviewForm.reference,
          websiteCode,
          rating: Number(reviewForm.rating),
          description: reviewForm.description
        })
      });
      setReviewForm({ reference: "", rating: 5, description: "" });
      setSuccess("Thanks! Your review has been submitted for moderation.");
    } catch (err) {
      setError(err.message);
    }
  };

  const reviewAverage = useMemo(() => {
    if (!reviews.length) return 0;
    const sum = reviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
    return sum / reviews.length;
  }, [reviews]);

  const theme = publicSite?.theme || { primaryColor: "#0F172A", accentColor: "#06B6D4" };
  const siteName = publicSite?.siteName?.trim() || "Airport Parking";
  const headline =
    publicSite?.pageTitle?.trim() ||
    (publicSite?.siteName ? `Book parking with ${publicSite.siteName}` : "Stress-free airport parking, redesigned.");
  const introHtml = publicSite?.introduction?.trim();
  const whyChooseHtml = publicSite?.whyChoose?.trim();
  const reviewsBannerSrc = websiteAssetUrl(publicSite?.reviewsBanner);

  const termsPath = pathWithPublicSiteQuery("/terms-and-conditions", searchSuffix);

  return (
    <PublicSiteRoot publicSite={publicSite}>
      <PublicSiteChrome
        publicSite={publicSite}
        menuOpen={menuOpen}
        setMenuOpen={setMenuOpen}
        searchSuffix={searchSuffix}
      >
      <div className="ref-step-bar-wrap">
        <div className="ref-step-bar" role="list">
        <div
          className={`ref-step-cell ${bookingPhase === "dates" ? "ref-step-complete" : "ref-step-done"}`}
          role="listitem"
        >
          <div className="ref-step-label">
            <span>Enter Dates</span>
          </div>
        </div>
        <div
          className={`ref-step-cell ${
            bookingPhase === "parking" ? "ref-step-complete" : bookingPhase === "details" ? "ref-step-done" : ""
          }`}
          role="listitem"
        >
          <div className="ref-step-label">
            <span>Select Parking</span>
          </div>
        </div>
        <div className={`ref-step-cell ${bookingPhase === "details" ? "ref-step-complete" : ""}`} role="listitem">
          <div className="ref-step-label">
            <span>Provide Details</span>
          </div>
        </div>
        <div className="ref-step-cell" role="listitem">
          <div className="ref-step-label">
            <span>Confirmation</span>
          </div>
        </div>
        </div>
      </div>

      <section
        className={`ref-hero ${bookingPhase === "parking" || bookingPhase === "details" ? "ref-hero--step2" : ""}`}
      >
        <div className="ref-hero-bg z-0" style={{ backgroundImage: `url(${HERO_IMAGE})` }} />
        <div
          className="ref-hero-overlay"
          style={{
            background: `linear-gradient(180deg, rgba(15,23,42,0.55) 0%, ${hexToRgba(
              theme.primaryColor,
              0.78
            )} 60%, ${hexToRgba(theme.primaryColor, 0.92)} 100%)`
          }}
          aria-hidden
        />
        <div className="ref-hero-inner relative">
          {bookingPhase === "dates" ? (
            <span className="ref-hero-eyebrow">
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
              Airport parking made simple
            </span>
          ) : null}
          <h1 className="ref-hero-title">{headline}</h1>
          {bookingPhase === "dates" ? (
            <p className="ref-hero-subtitle">
              Compare trusted operators, see live prices for your dates, and book with confidence in under two minutes.
            </p>
          ) : null}
          {bookingPhase === "dates" ? (
            <div className="ref-form-card mx-auto max-w-2xl sm:mx-0">
              <p className="ref-form-card-title">Find your parking</p>
              <form className="space-y-1" onSubmit={(e) => e.preventDefault()}>
                <div>
                  <span className="ref-field-label">
                    <Calendar className="h-3.5 w-3.5" aria-hidden />
                    Parking from
                  </span>
                  <div className="ref-step1-grid">
                    <DateField
                      required
                      value={form.departureAt}
                      onChange={(v) =>
                        setForm((prev) => ({
                          ...prev,
                          departureAt: v,
                          returnAt: addDaysToYmd(v, 7)
                        }))
                      }
                      placeholder="Select date"
                      min={todayYmd}
                      displayFormat="dd/MM/yyyy"
                      buttonClassName="ref-input"
                    />
                    <label className="block min-w-0">
                      <span className="sr-only">Parking from time</span>
                      <select
                        className="ref-input"
                        value={form.departureTime}
                        onChange={(e) => setForm((prev) => ({ ...prev, departureTime: e.target.value }))}
                        aria-label="Parking from time"
                      >
                        {HALF_HOUR_TIME_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
                <div className="pt-3">
                  <span className="ref-field-label">
                    <CalendarCheck className="h-3.5 w-3.5" aria-hidden />
                    Collecting car
                  </span>
                  <div className="ref-step1-grid">
                    <DateField
                      required
                      value={form.returnAt}
                      onChange={(v) => setForm((prev) => ({ ...prev, returnAt: v }))}
                      placeholder="Select date"
                      min={form.departureAt || todayYmd}
                      displayFormat="dd/MM/yyyy"
                      buttonClassName="ref-input"
                    />
                    <label className="block min-w-0">
                      <span className="sr-only">Collecting car time</span>
                      <select
                        className="ref-input"
                        value={form.returnTime}
                        onChange={(e) => setForm((prev) => ({ ...prev, returnTime: e.target.value }))}
                        aria-label="Collecting car time"
                      >
                        {HALF_HOUR_TIME_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
                <div className="ref-promo-row">
                  <label className="block min-w-0">
                    <span className="ref-field-label">
                      <Tag className="h-3.5 w-3.5" aria-hidden />
                      Promo code <span className="ml-1 text-[0.6875rem] font-normal text-slate-400">(optional)</span>
                    </span>
                    <input
                      className="ref-input font-mono uppercase tracking-wider"
                      value={form.promoCode}
                      onChange={(e) => setForm((prev) => ({ ...prev, promoCode: e.target.value }))}
                      placeholder="Enter code"
                      maxLength={48}
                      autoComplete="off"
                    />
                  </label>
                  <div className="flex min-h-[48px] items-end">
                    <button type="button" className="ref-btn-primary" onClick={handleFindParking}>
                      Find parking
                    </button>
                  </div>
                </div>
                {error ? (
                  <div className="ref-banner ref-banner--error" role="alert">
                    <TriangleAlert className="h-4 w-4" aria-hidden />
                    <p>{error}</p>
                  </div>
                ) : null}
                <label className="ref-terms-row">
                  <input
                    type="checkbox"
                    className="ref-terms-checkbox"
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                  />
                  <span>
                    By clicking Find Parking you agree to this website&apos;s{" "}
                    <Link
                      to={termsPath}
                      className="underline"
                      style={{ color: "var(--ref-primary)" }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      terms and conditions
                    </Link>
                    .
                  </span>
                </label>
                <div className="ref-trust-checkout">
                  <div className="ref-trust-checkout-main">
                    <Lock className="h-4 w-4" strokeWidth={2} aria-hidden />
                    <span>Guaranteed safe &amp; secure checkout</span>
                    <a
                      className="ref-stripe-wordmark"
                      href="https://stripe.com"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Powered by Stripe
                    </a>
                  </div>
                  <div className="ref-pay-brands" aria-label="Accepted payment methods">
                    <span className="ref-pay-brand ref-pay-brand--visa">VISA</span>
                    <span className="ref-pay-brand ref-pay-brand--mc">MC</span>
                    <span className="ref-pay-brand ref-pay-brand--amex">AMEX</span>
                    <span className="ref-pay-brand ref-pay-brand--jcb">JCB</span>
                    <span className="ref-pay-brand ref-pay-brand--disc">DISC</span>
                    <span className="ref-pay-brand ref-pay-brand--din">DINERS</span>
                    <span className="ref-pay-brand ref-pay-brand--up">UNIONPAY</span>
                  </div>
                </div>
              </form>
            </div>
          ) : null}
        </div>
      </section>

      <div
        className={`ref-content-band${
          bookingPhase === "parking" || bookingPhase === "details" ? " ref-content-band--booking" : ""
        }`}
      >
        {bookingPhase === "parking" || bookingPhase === "details" ? (
          <div className="ref-parking-context-strip">
            <div className="ref-parking-context-inner">
              <span className="ref-parking-context-title">
                <MapPin className="h-4 w-4 shrink-0" aria-hidden />
                {parkingLocationHeadline}
              </span>
              <span className="ref-parking-context-dates">{parkingDatesSummary}</span>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {bookingPhase === "details" ? (
                  <button
                    type="button"
                    className="ref-link-change-dates"
                    onClick={() => {
                      setBookingPhase("parking");
                      setPaymentSectionVisible(false);
                      setError("");
                      requestAnimationFrame(() => {
                        document.getElementById("booking-parking-section")?.scrollIntoView({
                          behavior: "smooth",
                          block: "start"
                        });
                      });
                    }}
                  >
                    <Car className="h-3.5 w-3.5" aria-hidden />
                    Change parking
                  </button>
                ) : null}
                <button
                  type="button"
                  className="ref-link-change-dates"
                  onClick={() => {
                    setBookingPhase("dates");
                    setPaymentSectionVisible(false);
                    setError("");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  <Calendar className="h-3.5 w-3.5" aria-hidden />
                  Change dates
                </button>
              </div>
            </div>
          </div>
        ) : null}
        {success ? (
          <div className="mx-auto max-w-3xl px-4 pb-4 sm:px-6">
            <div className="ref-banner ref-banner--success" role="status">
              <CheckCircle2 className="h-4 w-4" aria-hidden />
              <p>{success}</p>
            </div>
          </div>
        ) : null}
        {bookingPhase === "parking" ? (
          <div id="booking-parking-section" className="mb-12">
            {form.promoCode?.trim() ? (
              <div className="mx-auto mb-4 max-w-6xl px-4 sm:px-6">
                <div className="ref-banner ref-banner--info">
                  <Tag className="h-4 w-4" aria-hidden />
                  <p>
                    Promo code applied:{" "}
                    <span className="font-mono font-semibold uppercase">{form.promoCode.trim()}</span>
                  </p>
                </div>
              </div>
            ) : null}
            {loadingProducts ? (
              <div className="ref-product-grid">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="ref-skeleton-card" aria-hidden>
                    <div className="ref-skeleton-visual ref-skeleton-block" style={{ borderRadius: 0 }} />
                    <div className="ref-skeleton-body">
                      <div className="ref-skeleton-block h-6 w-2/3" />
                      <div className="ref-skeleton-block h-3 w-1/3" />
                      <div className="ref-skeleton-block h-3 w-5/6" />
                      <div className="ref-skeleton-block h-3 w-4/6" />
                    </div>
                    <div className="ref-skeleton-aside">
                      <div className="ref-skeleton-block h-7 w-20" />
                      <div className="ref-skeleton-block h-3 w-24" />
                      <div className="ref-skeleton-block h-10 w-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="ref-product-grid">
                {products.map((p) => {
                  const g = gridQuotes[p._id];
                  const isSelected = form.productId === p._id;
                  const bullets = getProductFeatureBullets(p);
                  const ratings = [
                    { label: "Accessibility", pct: clampPct(p.scoreAccessibility) },
                    { label: "Value", pct: clampPct(priceValueScores[p._id] ?? 70) },
                    { label: "Efficiency", pct: clampPct(p.scoreEfficiency) },
                    { label: "Security", pct: clampPct(p.scoreSecurity) }
                  ];
                  const blocked = g?.status === "blocked" || g?.status === "error";
                  const loadingQ = !g || g.status === "loading";
                  const priceNum =
                    (g?.status === "ok" || g?.status === "blocked") &&
                    g.quote &&
                    typeof g.quote.subtotalBeforePromo === "number"
                      ? g.quote.subtotalBeforePromo
                      : null;
                  const categoryLabel = parkingTypeLabel(p.parkingType);
                  return (
                    <article
                      key={p._id}
                      className={`ref-product-card ${isSelected ? "ref-product-card--selected" : ""}`}
                    >
                      <div
                        className="ref-product-card-visual"
                        style={{ backgroundImage: `url(${HERO_IMAGE})` }}
                        aria-hidden
                      >
                        <span className="ref-product-badge">
                          <Car className="h-3 w-3" aria-hidden strokeWidth={2.5} />
                          {categoryLabel}
                        </span>
                        <div className="ref-product-ratings">
                          {ratings.map((r) => (
                            <div key={r.label} className="ref-product-rating-row">
                              <span className="ref-product-rating-label">
                                <span>{r.label}</span>
                                <span className="ref-product-rating-label-pct">{r.pct}%</span>
                              </span>
                              <div className="ref-product-rating-track">
                                <div className="ref-product-rating-fill" style={{ width: `${r.pct}%` }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="ref-product-card-body">
                        <h2 className="ref-product-card-title">{p.name}</h2>
                        <div className="ref-product-card-accent" aria-hidden />
                        <ul className="ref-product-features">
                          {bullets.map((row) => {
                            const Fi = row.Icon;
                            return (
                              <li key={row.text} className="ref-product-feature">
                                <Fi aria-hidden strokeWidth={2} />
                                <span>{row.text}</span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                      <div className="ref-product-card-aside">
                        <div className="ref-product-price-wrap">
                          {loadingQ ? (
                            <div className="ref-product-price text-lg text-slate-400">…</div>
                          ) : priceNum != null ? (
                            <>
                              <span className="ref-product-price-from">From</span>
                              <div className="ref-product-price">£{priceNum.toFixed(2)}</div>
                            </>
                          ) : (
                            <div className="ref-product-price text-base text-slate-400">—</div>
                          )}
                          <span className="ref-product-price-note">Total for your dates</span>
                        </div>
                        {!loadingQ && blocked && g?.reason ? (
                          <span className="ref-product-price-note block text-xs text-rose-700" role="status">
                            {g.reason}
                          </span>
                        ) : null}
                        <button
                          type="button"
                          className={`ref-product-select-btn ${isSelected ? "ref-product-select-btn--active" : ""} ${blocked ? "ref-product-select-btn--sold" : ""}`}
                          disabled={loadingQ || blocked}
                          onClick={() => !blocked && !loadingQ && selectParkingProduct(p._id)}
                        >
                          {loadingQ ? "Loading…" : blocked ? "Sold out" : isSelected ? "✓ Selected" : "Select"}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}
        {bookingPhase === "details" ? (
          <div id="booking-details-section" className="mb-12 px-4 sm:px-6">
            <div className="ref-provide-layout mx-auto max-w-6xl">
              <div className="ref-provide-main">
                <div className="ref-form-card ref-provide-card">
                  <h2 className="ref-provide-page-title">
                    Confirm your booking with {selectedProduct?.name || siteName}
                  </h2>
                  <p className="ref-provide-page-lead">
                    A few quick details and we&apos;ll have everything ready for your trip.
                  </p>
                  {within48Hours ? (
                    <div className="ref-provide-alert" role="alert">
                      <TriangleAlert className="ref-provide-alert-icon h-5 w-5 shrink-0" aria-hidden strokeWidth={2} />
                      <p>
                        Your booking is for within 48 hours of now. This means it cannot be changed or cancelled.
                      </p>
                    </div>
                  ) : null}
                  <div className="mt-2 space-y-7" role="group" aria-label="Booking and payment details">
                    <fieldset className="border-0 p-0">
                      <legend className="ref-section-header w-full">
                        <span className="ref-section-header-icon">
                          <Car className="h-4 w-4" aria-hidden strokeWidth={2} />
                        </span>
                        <span className="ref-section-header-title">Car details</span>
                      </legend>
                      <div className="ref-field-grid-2">
                        <label className="block">
                          <span className="ref-field-label">Car registration</span>
                          <input
                            className="ref-input"
                            value={form.vehicleReg}
                            onChange={(e) => setForm((prev) => ({ ...prev, vehicleReg: e.target.value }))}
                            required
                            autoComplete="off"
                          />
                        </label>
                        <label className="block">
                          <span className="ref-field-label">Car manufacturer</span>
                          <input
                            className="ref-input"
                            value={form.vehicleMake}
                            onChange={(e) => setForm((prev) => ({ ...prev, vehicleMake: e.target.value }))}
                            autoComplete="off"
                          />
                        </label>
                        <label className="block">
                          <span className="ref-field-label">Car model</span>
                          <input
                            className="ref-input"
                            value={form.vehicleModel}
                            onChange={(e) => setForm((prev) => ({ ...prev, vehicleModel: e.target.value }))}
                            autoComplete="off"
                          />
                        </label>
                        <label className="block">
                          <span className="ref-field-label">Car colour</span>
                          <input
                            className="ref-input"
                            value={form.vehicleColour}
                            onChange={(e) => setForm((prev) => ({ ...prev, vehicleColour: e.target.value }))}
                            autoComplete="off"
                          />
                        </label>
                      </div>
                    </fieldset>
                    <fieldset className="border-0 p-0">
                      <legend className="ref-section-header w-full">
                        <span className="ref-section-header-icon">
                          <Plane className="h-4 w-4" aria-hidden strokeWidth={2} />
                        </span>
                        <span className="ref-section-header-title">Flight details</span>
                      </legend>
                      <div className="ref-field-grid-2">
                        <label className="block">
                          <span className="ref-field-label">Departure terminal</span>
                          <select
                            className="ref-input"
                            value={form.departureTerminal}
                            onChange={(e) => setForm((prev) => ({ ...prev, departureTerminal: e.target.value }))}
                          >
                            <option value="">Select terminal</option>
                            {TERMINAL_OPTIONS.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          <span className="ref-field-label">Return terminal</span>
                          <select
                            className="ref-input"
                            value={form.returnTerminal}
                            onChange={(e) => setForm((prev) => ({ ...prev, returnTerminal: e.target.value }))}
                          >
                            <option value="">Select terminal</option>
                            {TERMINAL_OPTIONS.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          <span className="ref-field-label">Departure flight number</span>
                          <input
                            className="ref-input"
                            value={form.departureFlightNumber}
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                departureFlightNumber: e.target.value.toUpperCase().slice(0, 10)
                              }))
                            }
                            maxLength={10}
                            autoComplete="off"
                          />
                        </label>
                        <label className="block">
                          <span className="ref-field-label">Return flight number</span>
                          <input
                            className="ref-input"
                            value={form.returnFlightNumber}
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                returnFlightNumber: e.target.value.toUpperCase().slice(0, 10)
                              }))
                            }
                            maxLength={10}
                            autoComplete="off"
                          />
                        </label>
                      </div>
                    </fieldset>
                    <fieldset className="border-0 p-0">
                      <legend className="ref-section-header w-full">
                        <span className="ref-section-header-icon">
                          <User className="h-4 w-4" aria-hidden strokeWidth={2} />
                        </span>
                        <span className="ref-section-header-title">Your details</span>
                      </legend>
                      <div className="ref-field-grid-2">
                        <label className="block">
                          <span className="ref-field-label">First name</span>
                          <input
                            className="ref-input"
                            value={form.firstName}
                            onChange={(e) => setForm((prev) => ({ ...prev, firstName: e.target.value }))}
                            required
                            autoComplete="given-name"
                          />
                        </label>
                        <label className="block">
                          <span className="ref-field-label">Surname</span>
                          <input
                            className="ref-input"
                            value={form.surname}
                            onChange={(e) => setForm((prev) => ({ ...prev, surname: e.target.value }))}
                            required
                            autoComplete="family-name"
                          />
                        </label>
                        <label className="block">
                          <span className="ref-field-label">Email</span>
                          <input
                            type="email"
                            className="ref-input"
                            value={form.email}
                            onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                            required
                            autoComplete="email"
                          />
                        </label>
                        <label className="block">
                          <span className="ref-field-label">Contact number</span>
                          <input
                            className="ref-input"
                            value={form.phone}
                            onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                            autoComplete="tel"
                          />
                        </label>
                      </div>
                    </fieldset>
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        className="ref-terms-checkbox mt-0.5"
                        checked={form.marketingOptOut}
                        onChange={(e) => setForm((prev) => ({ ...prev, marketingOptOut: e.target.checked }))}
                      />
                      <span>
                        Tick this box if you do not wish to receive offers and other communications from{" "}
                        <strong className="font-semibold text-slate-900">{siteName}</strong>.
                      </span>
                    </label>
                    {error && !paymentSectionVisible ? (
                      <div className="ref-banner ref-banner--error" role="alert">
                        <TriangleAlert className="h-4 w-4" aria-hidden />
                        <p>{error}</p>
                      </div>
                    ) : null}
                    <button
                      type="button"
                      className="ref-proceed-payment-btn"
                      style={{ backgroundColor: theme.primaryColor }}
                      onClick={handleProceedToPayment}
                    >
                      <Lock className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                      Proceed to payment
                    </button>
                    {paymentSectionVisible ? (
                      <div id="ref-payment-section" className="space-y-4 border-t border-slate-200 pt-6">
                        {activeAddons.length ? (
                          <fieldset className="ref-addon-group">
                            <legend className="ref-addon-legend">
                              <Sparkles className="h-3.5 w-3.5" aria-hidden />
                              Optional extras
                            </legend>
                            <div className="ref-addon-list">
                              {activeAddons.map((a) => {
                                const id = String(a._id);
                                const active = selectedAddonIds.includes(id);
                                return (
                                  <label
                                    key={id}
                                    className={`ref-addon-tile ${active ? "ref-addon-tile--active" : ""}`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={active}
                                      onChange={() => toggleAddon(id)}
                                    />
                                    <div className="ref-addon-tile-body">
                                      <span className="ref-addon-tile-name">{a.name}</span>
                                      {a.description ? (
                                        <span className="ref-addon-tile-desc">{a.description}</span>
                                      ) : null}
                                    </div>
                                    <span className="ref-addon-tile-price">
                                      +£{Number(a.price || 0).toFixed(2)}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </fieldset>
                        ) : null}

                        {quoteLoading && selectedProduct && form.departureAt && form.returnAt ? (
                          <p className="text-sm text-slate-500">Updating price…</p>
                        ) : null}

                        {quoteError && selectedProduct && form.departureAt && form.returnAt ? (
                          <div className="ref-banner ref-banner--warning" role="alert">
                            <TriangleAlert className="h-4 w-4" aria-hidden />
                            <p>{quoteError}</p>
                          </div>
                        ) : null}

                        {quote ? (
                          <div className="ref-summary-box">
                            <div className="ref-summary-row">
                              <span>
                                Parking <span className="text-slate-400">·</span>{" "}
                                <span className="text-slate-500">{quote.days} day{quote.days === 1 ? "" : "s"}</span>
                              </span>
                              <strong>£{quote.parkingSubtotal.toFixed(2)}</strong>
                            </div>
                            {quote.addonTotal > 0 ? (
                              <div className="ref-summary-row">
                                <span>Optional extras</span>
                                <strong>£{quote.addonTotal.toFixed(2)}</strong>
                              </div>
                            ) : null}
                            {Number(quote.bookingFee) > 0 ? (
                              <div className="ref-summary-row">
                                <span>Booking fee</span>
                                <strong>£{Number(quote.bookingFee).toFixed(2)}</strong>
                              </div>
                            ) : null}
                            <div className="ref-summary-divider" />
                            <div className="ref-summary-total">
                              <span className="ref-summary-total-label">Total before promo</span>
                              <span className="ref-summary-total-value">
                                £{Number(quote.totalDueBeforePromo ?? quote.subtotalBeforePromo).toFixed(2)}
                              </span>
                            </div>
                            <p className="ref-summary-note">
                              Promo codes are applied when you complete your booking.
                            </p>
                          </div>
                        ) : null}

                        {error && paymentSectionVisible ? (
                          <div className="ref-banner ref-banner--error" role="alert">
                            <TriangleAlert className="h-4 w-4" aria-hidden />
                            <p>{error}</p>
                          </div>
                        ) : null}

                        {checkout?.clientSecret ? (
                          <StripeCheckout
                            clientSecret={checkout.clientSecret}
                            publishableKey={checkout.publishableKey}
                            websiteId={
                              publicSite?.id != null && Number(publicSite.id) > 0
                                ? Number(publicSite.id)
                                : undefined
                            }
                            onPaid={() =>
                              setSuccess(
                                checkout.bookingRef
                                  ? `Payment completed. Booking ${checkout.bookingRef} is confirmed.`
                                  : "Payment completed. Your booking is confirmed."
                              )
                            }
                            onError={(msg) => setError(msg)}
                          />
                        ) : (
                          <>
                            {stripeEnabled ? (
                              <fieldset className="ref-payment-group">
                                <legend className="ref-payment-legend">
                                  <Wallet className="h-3.5 w-3.5" aria-hidden />
                                  Payment
                                </legend>
                                <div className="ref-payment-list">
                                  {/* Pay on arrival — hidden while only Stripe card checkout is offered.
                                  <label
                                    className={`ref-payment-tile ${paymentChoice === "arrival" ? "ref-payment-tile--active" : ""}`}
                                  >
                                    <input
                                      type="radio"
                                      name="ref-public-payment-method"
                                      checked={paymentChoice === "arrival"}
                                      onChange={() => setPaymentChoice("arrival")}
                                    />
                                    <span className="ref-payment-tile-icon">
                                      <Receipt className="h-4 w-4" aria-hidden strokeWidth={2} />
                                    </span>
                                    <span className="ref-payment-tile-body">
                                      <span className="ref-payment-tile-name">Pay on arrival</span>
                                      <span className="ref-payment-tile-desc">
                                        Confirm now and pay when you arrive at the car park.
                                      </span>
                                    </span>
                                  </label>
                                  */}
                                  <div className="ref-payment-tile ref-payment-tile--active">
                                    <span className="ref-payment-tile-icon">
                                      <CreditCard className="h-4 w-4" aria-hidden strokeWidth={2} />
                                    </span>
                                    <span className="ref-payment-tile-body">
                                      <span className="ref-payment-tile-name">Pay by card</span>
                                      <span className="ref-payment-tile-desc">
                                        {paymentConfig?.legacyExternalPayment
                                          ? "Continue on the operator's secure payment page."
                                          : "Pay securely online before you travel."}
                                      </span>
                                    </span>
                                  </div>
                                </div>
                              </fieldset>
                            ) : (
                              <div className="ref-banner ref-banner--warning" role="alert">
                                <TriangleAlert className="h-4 w-4" aria-hidden />
                                <p>Online card payment is not enabled for this site. Please contact support to complete your booking.</p>
                              </div>
                            )}

                            <button
                              type="button"
                              className="ref-btn-primary w-full"
                              style={{ backgroundColor: theme.primaryColor }}
                              disabled={
                                submitting ||
                                loadingProducts ||
                                !pricingReady ||
                                !paymentSectionVisible ||
                                !stripeEnabled ||
                                Boolean(checkout)
                              }
                              onClick={handlePaymentStepSubmit}
                            >
                              {submitting
                                ? "Preparing payment…"
                                : paymentConfig?.legacyExternalPayment
                                  ? "Continue to payment"
                                  : "Pay by card"}
                            </button>
                          </>
                        )}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
              <aside className="ref-provide-aside">
                <div className="ref-provide-aside-inner">
                  <div className="ref-form-card ref-provide-sidebar">
                    <p className="ref-sidebar-title">Your booking</p>
                    <p className="ref-sidebar-product">{selectedProduct?.name || siteName}</p>
                    <div className="ref-sidebar-divider" />
                    <div className="ref-sidebar-date">
                      <span className="ref-sidebar-date-icon">
                        <Calendar className="h-3.5 w-3.5" aria-hidden strokeWidth={2} />
                      </span>
                      <span>
                        <span className="ref-sidebar-date-label">From</span>
                        <span className="ref-sidebar-date-value">
                          {formatLocaleDateTime(form.departureAt, form.departureTime)}
                        </span>
                      </span>
                    </div>
                    <div className="ref-sidebar-date">
                      <span className="ref-sidebar-date-icon">
                        <CalendarCheck className="h-3.5 w-3.5" aria-hidden strokeWidth={2} />
                      </span>
                      <span>
                        <span className="ref-sidebar-date-label">To</span>
                        <span className="ref-sidebar-date-value">
                          {formatLocaleDateTime(form.returnAt, form.returnTime)}
                        </span>
                      </span>
                    </div>
                    <div className="ref-sidebar-divider" />
                    {quoteLoading ? (
                      <p className="text-sm text-slate-500">Updating price…</p>
                    ) : quote ? (
                      <div className="ref-summary-box">
                        <div className="ref-summary-row">
                          <span>Parking + extras</span>
                          <strong>£{Number(quote.subtotalBeforePromo).toFixed(2)}</strong>
                        </div>
                        {Number(quote.bookingFee) > 0 ? (
                          <div className="ref-summary-row">
                            <span>Booking fee</span>
                            <strong>£{Number(quote.bookingFee).toFixed(2)}</strong>
                          </div>
                        ) : null}
                        <div className="ref-summary-divider" />
                        <div className="ref-summary-total">
                          <span className="ref-summary-total-label">Total</span>
                          <span className="ref-summary-total-value">
                            £{Number(quote.totalDueBeforePromo ?? quote.subtotalBeforePromo).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-400">Pricing will appear here.</p>
                    )}
                    <p className="mt-3 text-[0.6875rem] leading-relaxed text-slate-500">
                      By reserving parking you agree to our{" "}
                      <Link
                        to={termsPath}
                        className="font-medium underline"
                        style={{ color: theme.primaryColor }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        booking terms and conditions
                      </Link>
                      .
                    </p>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        ) : null}
        {bookingPhase === "dates" ? (
          <div className="ref-marketing-section">
            <span className="ref-marketing-eyebrow">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              Why book with us
            </span>
            <h2 className="ref-marketing-heading">Fast, secure and fully insured</h2>
            {introHtml ? (
              <div
                className="public-site-intro max-w-3xl text-base leading-relaxed text-slate-600 [&_a]:text-[var(--ref-primary)] [&_a]:underline [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(introHtml) }}
              />
            ) : (
              <p className="ref-marketing-lead">
                Compare premium parking options, book in minutes, and track your reservation with clear confirmation
                steps.
              </p>
            )}
            <div className="ref-feature-grid">
              {[
                {
                  Icon: Headphones,
                  title: "24/7 Support",
                  desc: "Speak to our team before, during, and after your trip."
                },
                {
                  Icon: Clock,
                  title: "Flexible Cancellation",
                  desc: "Plans change — review terms for amend and cancel options."
                },
                {
                  Icon: ShieldCheck,
                  title: "Secure Facility",
                  desc: "Park with confidence at vetted, insured locations."
                }
              ].map(({ Icon, title, desc }) => (
                <article key={title} className="ref-feature-card">
                  <span className="ref-feature-icon">
                    <Icon className="h-5 w-5" aria-hidden strokeWidth={2} />
                  </span>
                  <h3 className="ref-feature-title">{title}</h3>
                  <p className="ref-feature-desc">{desc}</p>
                </article>
              ))}
            </div>
            <nav className="mt-8 flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium" aria-label="Parking guides">
              <Link to={pathWithPublicSiteQuery("/park-and-ride", searchSuffix)}>Park and ride at BHX</Link>
              <Link to={pathWithPublicSiteQuery("/meet-and-greet", searchSuffix)}>Meet and greet at BHX</Link>
              <Link to={pathWithPublicSiteQuery("/faq", searchSuffix)}>Parking FAQ</Link>
            </nav>
          </div>
        ) : null}
      </div>

      <section id="reviews-section" className="ref-reviews-section">
        <div className="ref-reviews-header">
          <span className="ref-reviews-header-eyebrow">
            <Star className="h-3.5 w-3.5 fill-current" aria-hidden />
            Customer reviews
          </span>
          <h2 className="ref-marketing-heading">What our customers say</h2>
          {reviews.length ? (
            <div className="ref-reviews-summary" aria-label={`Average rating ${reviewAverage.toFixed(1)} out of 5`}>
              <span className="ref-reviews-summary-rating">{reviewAverage.toFixed(1)}</span>
              <span className="ref-reviews-summary-stars">
                {Array.from({ length: 5 }, (_, i) => (
                  <Star
                    key={i}
                    className={`h-4 w-4 ${i < Math.round(reviewAverage) ? "fill-current" : "opacity-30"}`}
                    aria-hidden
                  />
                ))}
              </span>
              <span className="ref-reviews-summary-count">
                Based on {reviews.length} recent {reviews.length === 1 ? "review" : "reviews"}
              </span>
            </div>
          ) : null}
        </div>
        {reviewsBannerSrc ? (
          <div className="ref-reviews-banner">
            <img src={reviewsBannerSrc} alt="" />
          </div>
        ) : null}
        <div className="ref-reviews-grid">
          <article className="ref-review-card">
            <h3 className="ref-review-card-title">Recent reviews</h3>
            <div className="ref-review-list">
              {reviews.length ? (
                reviews.map((item) => (
                  <div key={item._id} className="ref-review-item">
                    <div className="ref-review-stars" aria-label={`${item.rating} out of 5 stars`}>
                      {Array.from({ length: 5 }, (_, i) => (
                        <Star
                          key={i}
                          className={`h-3.5 w-3.5 ${i < item.rating ? "fill-current" : "opacity-30"}`}
                          aria-hidden
                        />
                      ))}
                    </div>
                    <p className="ref-review-text">
                      &ldquo;{item.description || "Great service"}&rdquo;
                    </p>
                    <p className="ref-review-author">
                      {item.customerName || "Verified customer"}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500">No public reviews available yet.</p>
              )}
            </div>
          </article>

          <article className="ref-review-card">
            <h3 className="ref-review-card-title">Leave a review</h3>
            <p className="mt-1 text-sm text-slate-600">Already parked with us? Share feedback using your reference.</p>
            <form className="mt-4 space-y-3" onSubmit={submitReview}>
              <label className="block">
                <span className="ref-field-label">Booking reference</span>
                <input
                  className="ref-input"
                  value={reviewForm.reference}
                  onChange={(e) => setReviewForm((prev) => ({ ...prev, reference: e.target.value }))}
                  required
                />
              </label>
              <div className="block">
                <span className="ref-field-label">Your rating</span>
                <div className="ref-stars-input" role="radiogroup" aria-label="Your rating">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={Number(reviewForm.rating) === n}
                      aria-label={`${n} ${n === 1 ? "star" : "stars"}`}
                      className={`ref-star-btn ${Number(reviewForm.rating) >= n ? "is-active" : ""}`}
                      onClick={() => setReviewForm((prev) => ({ ...prev, rating: n }))}
                    >
                      <Star className="h-7 w-7 fill-current" aria-hidden />
                    </button>
                  ))}
                </div>
              </div>
              <label className="block">
                <span className="ref-field-label">Comment</span>
                <textarea
                  className="ref-input min-h-[5rem]"
                  rows={4}
                  placeholder="Tell us about your experience…"
                  value={reviewForm.description}
                  onChange={(e) => setReviewForm((prev) => ({ ...prev, description: e.target.value }))}
                />
              </label>
              <button type="submit" className="ref-btn-secondary">
                Submit review
              </button>
            </form>
          </article>
        </div>
      </section>
      {bookingPhase === "dates" && whyChooseHtml ? (
        <section className="ref-marketing-section ref-why-choose-section">
          <span className="ref-marketing-eyebrow">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            Why choose us
          </span>
          <h2 className="ref-marketing-heading">Why book with us</h2>
          <div
            className="public-site-why-choose max-w-3xl text-base leading-relaxed text-slate-600 [&_a]:text-[var(--ref-primary)] [&_a]:underline [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(whyChooseHtml) }}
          />
        </section>
      ) : null}
      </PublicSiteChrome>
    </PublicSiteRoot>
  );
};
