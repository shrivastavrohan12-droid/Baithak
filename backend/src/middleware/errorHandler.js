import httpStatus from "http-status";

export const errorHandler = (err, _req, res, _next) => {
  console.error("Server Error:", err.message || err);
  const status = err.statusCode || httpStatus.INTERNAL_SERVER_ERROR;
  res.status(status).json({
    message: err.message || "Internal Server Error",
    error: process.env.NODE_ENV === "production" ? undefined : err.message,
  });
};
