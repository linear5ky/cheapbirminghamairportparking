import Stripe from "stripe";
import { env } from "../config/env.js";
import { paymentService } from "../services/paymentService.js";

// Checking a webhook signature needs only the endpoint's signing secret, not an API key, so this
// works when every website has its own Stripe account and no server-wide key is set.
const signatureVerifier = new Stripe("sk_webhook_signature_check_only");

export const stripeWebhookController = {
  handle(req, res) {
    const secrets = env.stripeWebhookSecrets;
    if (secrets.length === 0) {
      res.status(503).send("Stripe webhook is not configured");
      return;
    }

    const sig = req.headers["stripe-signature"];
    let event = null;
    for (const secret of secrets) {
      try {
        event = signatureVerifier.webhooks.constructEvent(req.body, sig, secret);
        break;
      } catch {
        // Signed for another account's endpoint, or not by Stripe: try the next secret.
      }
    }
    if (!event) {
      res.status(400).send("Invalid signature");
      return;
    }

    const handle = async () => {
      switch (event.type) {
        case "payment_intent.succeeded":
          await paymentService.reconcileStripePaymentIntentSucceeded(event.data.object);
          break;
        case "payment_intent.payment_failed":
          await paymentService.reconcileStripePaymentIntentFailed(event.data.object);
          break;
        case "charge.refunded":
          await paymentService.reconcileStripeChargeRefunded(event.data.object);
          break;
        default:
          break;
      }
    };

    handle()
      .then(() => res.json({ received: true }))
      .catch((err) => {
        // eslint-disable-next-line no-console
        console.error("Stripe webhook handling failed:", err);
        res.status(500).send("Webhook handler failed");
      });
  }
};
