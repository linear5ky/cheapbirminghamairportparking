import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { isCorsOriginAllowed } from "./services/websiteCorsOrigins.js";
import {
  ensureProductUploadsDir,
  ensureWebsiteUploadsDir,
  productUploadsDir,
  websiteUploadsDir
} from "./config/uploadPaths.js";

const helmetOptions =
  env.nodeEnv === "production"
    ? {
        contentSecurityPolicy: {
          directives: {
            ...helmet.contentSecurityPolicy.getDefaultDirectives(),
            "script-src": ["'self'", "https://js.stripe.com"],
            "frame-src": ["'self'", "https://js.stripe.com", "https://hooks.stripe.com"],
            "connect-src": ["'self'", "https://api.stripe.com", "https://*.stripe.com"]
          }
        }
      }
    : {
        contentSecurityPolicy: false
      };
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import apiRoutes from "./routes/index.js";
import stripeWebhookRoutes from "./routes/stripeWebhookRoutes.js";

export const app = express();

app.set("trust proxy", env.trustProxy);

app.use(
  cors({
    origin(origin, callback) {
      if (isCorsOriginAllowed(origin)) callback(null, true);
      else callback(null, false);
    },
    credentials: true
  })
);
app.use(cookieParser());
app.use(helmet(helmetOptions));
// Supplier integrations send their access token in the query string (legacy API contract), so it
// is masked before request URLs reach the logs.
morgan.token("safe-url", (req) =>
  String(req.originalUrl || req.url).replace(/(access_token=)[^&]*/gi, "$1[redacted]")
);
app.use(morgan(":method :safe-url :status :response-time ms - :res[content-length]"));

ensureWebsiteUploadsDir();
ensureProductUploadsDir();
app.use(
  "/api/v1/uploads/websites",
  (_req, res, next) => {
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    next();
  },
  express.static(websiteUploadsDir, { maxAge: "7d", etag: true })
);
app.use(
  "/api/v1/uploads/products",
  (_req, res, next) => {
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    next();
  },
  express.static(productUploadsDir, { maxAge: "7d", etag: true })
);

app.use("/api/v1/webhooks/stripe", express.raw({ type: "application/json" }), stripeWebhookRoutes);

app.use(express.json({ limit: "1mb" }));

app.use("/api/v1", apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);
