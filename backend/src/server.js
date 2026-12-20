import app from "./app.js";
import sequelize from "./config/database.js";
import { env } from "./config/env.js";
import { expireStalePaystackPayments } from "./modules/contributions/services/payment.service.js";

const EXPIRY_CHECK_MS = 5 * 60 * 1000;

const runExpiryCheck = () =>
  expireStalePaystackPayments().catch((error) =>
    console.error("Paystack expiry check failed:", error.message)
  );

const startServer = async () => {
  try {
    await sequelize.authenticate();

    console.log("Database connection established successfully.");

    app.listen(env.PORT, () => {
      console.log(`EasyBuy4Me API running on port ${env.PORT}`);
      console.log(`Environment: ${env.NODE_ENV}`);
    });

    // Abandoned checkouts stop reserving a member's balance. Each one is
    // re-checked with Paystack before it is abandoned.
    setTimeout(runExpiryCheck, 30 * 1000).unref();
    setInterval(runExpiryCheck, EXPIRY_CHECK_MS).unref();
  } catch (error) {
    console.error("Unable to start server:", error.message);
    process.exit(1);
  }
};

startServer();