import { CheckCircle2, Loader2, Mail, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { usePublicWebsiteConfig } from "../../hooks/usePublicWebsiteConfig.js";
import { api } from "../../services/api.js";
import { trackPurchaseConversion } from "./PublicGoogleTags.jsx";
import "../../styles/publicBookingReference.css";

export const PaymentReturnPage = () => {
  const [params] = useSearchParams();
  const paymentIntentId = params.get("payment_intent");
  const redirectStatusParam = params.get("redirect_status");
  const websiteIdParam = params.get("website_id");

  const websiteId = useMemo(() => {
    const n = Number(websiteIdParam);
    return Number.isInteger(n) && n > 0 ? n : undefined;
  }, [websiteIdParam]);

  const [state, setState] = useState({
    loading: Boolean(paymentIntentId),
    redirectStatus: redirectStatusParam || "",
    bookingRef: "",
    error: paymentIntentId ? "" : "Missing payment reference. Return to booking and try again, or contact support."
  });

  useEffect(() => {
    if (!paymentIntentId) return;

    let cancelled = false;
    const qs = new URLSearchParams({ paymentIntentId });
    if (websiteId != null) qs.set("websiteId", String(websiteId));

    api
      .request(`/payments/stripe/confirm-return?${qs.toString()}`)
      .then((response) => {
        if (cancelled) return;
        const data = response.data || {};
        setState({
          loading: false,
          redirectStatus: data.redirectStatus || redirectStatusParam || data.status || "",
          bookingRef: data.bookingRef || "",
          error: ""
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setState({
          loading: false,
          redirectStatus: "failed",
          bookingRef: "",
          error:
            "Your card payment was received but we could not confirm the booking automatically. Please contact support with your payment reference."
        });
      });

    return () => {
      cancelled = true;
    };
  }, [paymentIntentId, websiteId, redirectStatusParam]);

  const succeeded = !state.error && state.redirectStatus === "succeeded";
  const processing = state.redirectStatus === "processing";

  const { publicSite } = usePublicWebsiteConfig();
  const conversionSent = useRef(false);
  useEffect(() => {
    if (!succeeded || !state.bookingRef || !publicSite || conversionSent.current) return;
    conversionSent.current = true;
    trackPurchaseConversion(publicSite, state.bookingRef);
  }, [succeeded, state.bookingRef, publicSite]);

  return (
    <div className="ref-public-booking ref-return-shell">
      <div className="ref-return-card">
        {state.loading ? (
          <>
            <div className="ref-return-icon ref-return-icon--success">
              <Loader2 className="h-8 w-8 animate-spin" aria-hidden strokeWidth={2} />
            </div>
            <h1 className="ref-return-title">Confirming payment…</h1>
            <p className="ref-return-text">Please wait while we verify your payment with Stripe.</p>
          </>
        ) : (
          <>
            <div
              className={`ref-return-icon ${
                succeeded
                  ? "ref-return-icon--success"
                  : processing
                    ? "ref-return-icon--success"
                    : "ref-return-icon--error"
              }`}
            >
              {succeeded || processing ? (
                <CheckCircle2 className="h-8 w-8" aria-hidden strokeWidth={2} />
              ) : (
                <TriangleAlert className="h-8 w-8" aria-hidden strokeWidth={2} />
              )}
            </div>
            <h1 className="ref-return-title">
              {succeeded
                ? "Payment successful"
                : processing
                  ? "Payment processing"
                  : state.error
                    ? "Payment confirmation failed"
                    : "Payment not completed"}
            </h1>
            <p className="ref-return-text">
              {state.error
                ? state.error
                : succeeded
                  ? state.bookingRef
                    ? `Booking ${state.bookingRef} is confirmed. A confirmation email is on its way.`
                    : "Your booking is confirmed. A confirmation email is on its way."
                  : processing
                    ? "Your payment is still processing. You will receive a confirmation email once it completes."
                    : `Payment status: ${state.redirectStatus || "unknown"}. If you were charged, contact support with your booking reference.`}
            </p>
            {succeeded ? (
              <div className="ref-banner ref-banner--info mb-4 text-left">
                <Mail className="h-4 w-4" aria-hidden />
                <p>Check your inbox (and spam folder) for booking details and instructions.</p>
              </div>
            ) : null}
            <Link className="ref-btn-primary inline-flex w-full items-center justify-center" to="/">
              Back to home
            </Link>
          </>
        )}
      </div>
    </div>
  );
};
