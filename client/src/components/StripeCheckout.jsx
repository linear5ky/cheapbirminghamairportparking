import { useMemo, useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useStripe, useElements } from "@stripe/react-stripe-js";
import { api } from "../services/api.js";

function InnerForm({ returnUrl, websiteId, onPaid, onError }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);

  const confirmOnServer = async (paymentIntentId) => {
    const qs = new URLSearchParams({ paymentIntentId });
    if (websiteId != null && Number(websiteId) > 0) {
      qs.set("websiteId", String(websiteId));
    }
    await api.request(`/payments/stripe/confirm-return?${qs.toString()}`);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!stripe || !elements) return;
    setBusy(true);
    const result = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: returnUrl
      }
    });
    setBusy(false);
    if (result.error) {
      onError(result.error.message || "Payment failed");
      return;
    }
    if (result.paymentIntent?.status === "succeeded" && result.paymentIntent.id) {
      try {
        await confirmOnServer(result.paymentIntent.id);
      } catch (err) {
        onError(err.message || "Payment succeeded but booking could not be confirmed.");
        return;
      }
    }
    onPaid();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" aria-label="Card payment">
      <PaymentElement
        options={{
          paymentMethodOrder: ["card"],
          wallets: {
            applePay: "never",
            googlePay: "never"
          },
          layout: {
            type: "accordion",
            defaultCollapsed: false,
            radios: false
          }
        }}
      />
      <button type="submit" className="btn-primary w-full" disabled={!stripe || busy}>
        {busy ? "Processing..." : "Pay securely"}
      </button>
    </form>
  );
}

export function StripeCheckout({ clientSecret, publishableKey, websiteId, onPaid, onError }) {
  const stripePromise = useMemo(() => {
    if (!publishableKey) return null;
    return loadStripe(publishableKey);
  }, [publishableKey]);

  const returnUrl = useMemo(() => {
    const url = new URL(`${window.location.origin}/payment-return`);
    if (websiteId != null && Number(websiteId) > 0) {
      url.searchParams.set("website_id", String(websiteId));
    }
    return url.toString();
  }, [websiteId]);

  if (!stripePromise || !clientSecret) {
    return null;
  }

  return (
    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="mb-3 text-sm font-medium text-slate-800">Secure card payment</p>
      <Elements stripe={stripePromise} options={{ clientSecret }}>
        <InnerForm returnUrl={returnUrl} websiteId={websiteId} onPaid={onPaid} onError={onError} />
      </Elements>
    </div>
  );
}
