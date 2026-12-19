
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import swaggerUi from "swagger-ui-express";

import { env } from "./config/env.js";
import apiRoutes from "./routes/index.js";
import errorHandler from "./middlewares/errorHandler.js";
import openapiDocument from "./docs/openapi.js";

const app = express();

// Trust Render's reverse proxy for accurate client IP detection
app.set("trust proxy", 1);

app.use(helmet());

app.use(cors({
  origin: env.CORS_ORIGINS.split(",").map(origin => origin.trim()),
  credentials: true
}));

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

if (env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

// Swagger API Documentation
app.use(
  "/api-docs",
  swaggerUi.serve,
  swaggerUi.setup(openapiDocument, {
    explorer: true,
    customSiteTitle: "EasyBuy4Me API Documentation"
  })
);

// General API rate limiter
app.use("/api", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-8",
  legacyHeaders: false
}));

// API Routes
app.use(env.API_PREFIX, apiRoutes);

// Handle unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found"
  });
});

// Global error handler
app.use(errorHandler);

export default app;
