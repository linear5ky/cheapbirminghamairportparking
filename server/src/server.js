import { app } from "./app.js";
import { paymentService } from "./services/paymentService.js";
import { connectDatabase } from "./config/database.js";
import { assertSecureConfig, env } from "./config/env.js";
import {
  refreshWebsiteCorsOrigins,
  startWebsiteCorsOriginsPolling
} from "./services/websiteCorsOrigins.js";

const start = async () => {
  try {
    assertSecureConfig();
    await connectDatabase();
    await refreshWebsiteCorsOrigins();
    startWebsiteCorsOriginsPolling();
    const expire = () =>
      paymentService.expireAbandonedCheckouts().catch((err) => {
        // eslint-disable-next-line no-console
        console.error("Expiring abandoned checkouts failed:", err);
      });
    expire();
    setInterval(expire, 10 * 60 * 1000).unref();
    app.listen(env.port, () => {
      // eslint-disable-next-line no-console
      console.log(`API server listening on port ${env.port}`);
    });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("Failed to start server", error);
    process.exit(1);
  }
};

start();
