import app from "./app.js";
import sequelize from "./config/database.js";
import { env } from "./config/env.js";

const startServer = async () => {
  try {
    await sequelize.authenticate();

    console.log("Database connection established successfully.");

    app.listen(env.PORT, () => {
      console.log(`EasyBuy4Me API running on port ${env.PORT}`);
      console.log(`Environment: ${env.NODE_ENV}`);
    });
  } catch (error) {
    console.error("Unable to start server:", error.message);
    process.exit(1);
  }
};

startServer();