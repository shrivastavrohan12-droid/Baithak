import { env } from "./env.js";

const normalizeOrigin = (origin) => origin.replace(/\/+$/, "");

export const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  const normalizedOrigin = normalizeOrigin(origin);
  return (
    env.ALLOWED_ORIGINS.includes(normalizedOrigin) ||
    (env.NODE_ENV !== "production" && /^http:\/\/localhost:\d+$/.test(normalizedOrigin))
  );
};

export const corsOptions = {
  origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Authorization", "Content-Type"],
  credentials: true,
  optionsSuccessStatus: 204,
};
