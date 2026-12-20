// Fills in any environment variable the app requires, so the tests can import
// the real services. Values already in your .env or shell always win.
import "dotenv/config";

const defaults = {
  NODE_ENV: "test",
  DB_HOST: "127.0.0.1",
  DB_NAME: "easybuy4me_test",
  DB_USER: "root",
  JWT_ACCESS_SECRET: "test-access-secret-test-access-secret-0000",
  JWT_REFRESH_SECRET: "test-refresh-secret-test-refresh-secret-000",
  CLOUDINARY_CLOUD_NAME: "test",
  CLOUDINARY_API_KEY: "test",
  CLOUDINARY_API_SECRET: "test",
  PAYSTACK_SECRET_KEY: "sk_test_0000000000000000000000000000000000000000",
  PAYSTACK_CALLBACK_URL: "http://localhost:5173/member/contributions",
};

for (const [key, value] of Object.entries(defaults)) {
  if (!process.env[key]) process.env[key] = value;
}