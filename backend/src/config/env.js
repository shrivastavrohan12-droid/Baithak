import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env file manually if present (backend/.env or root .env)
const envCandidates = [
  path.resolve(__dirname, "../../../backend/.env"),
  path.resolve(__dirname, "../../../.env"),
  path.resolve(process.cwd(), ".env"),
  path.resolve(process.cwd(), "backend/.env"),
];

for (const envFile of envCandidates) {
  try {
    if (fs.existsSync(envFile)) {
      const content = fs.readFileSync(envFile, "utf-8");
      content.split(/\r?\n/).forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) return;
        const [key, ...val] = trimmed.split("=");
        if (key && val.length > 0) {
          const varKey = key.trim();
          const varVal = val.join("=").trim();
          if (!process.env[varKey]) {
            process.env[varKey] = varVal;
          }
        }
      });
    }
  } catch (err) {
    // silently continue to next candidate
  }
}

const normalizeOrigin = (origin) => origin.trim().replace(/\/+$/, "");
const configuredOrigins = [process.env.FRONTEND_URL, process.env.CORS_ORIGIN]
  .filter(Boolean)
  .flatMap((origins) => origins.split(","))
  .map(normalizeOrigin)
  .filter(Boolean);

export const env = {
  PORT: Number(process.env.PORT) || 8000,
  MONGO_URI:
    process.env.MONGO_URI ||
    process.env.MONGODB_URI ||
    "mongodb://127.0.0.1:27017/zoom",
  ALLOWED_ORIGINS: configuredOrigins.length > 0 ? configuredOrigins : ["http://localhost:3000"],
  NODE_ENV: process.env.NODE_ENV || "development",
};
