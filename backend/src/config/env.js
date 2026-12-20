import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(5000),
  API_PREFIX: z.string().default("/api/v1"),

  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().default(3306),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().default(""),

  CA: z.string().optional(),

  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),

  CORS_ORIGINS: z.string().default("http://localhost:5173,http://localhost:8081"),

  // Cloudinary configuration
  CLOUDINARY_CLOUD_NAME: z.string().min(1),
  CLOUDINARY_API_KEY: z.string().min(1),
  CLOUDINARY_API_SECRET: z.string().min(1),

  // Paystack (backend only: never expose these to the client)
  PAYSTACK_SECRET_KEY: z.string().startsWith("sk_"),
  PAYSTACK_CALLBACK_URL: z.string().url(),
  PAYSTACK_PENDING_MINUTES: z.coerce.number().int().min(10).max(1440).default(30)
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error(
    "Invalid environment configuration:",
    result.error.flatten().fieldErrors
  );
  process.exit(1);
}

export const env = result.data;