import httpStatus from "http-status";

export const errorHandler = (err, _req, res, _next) => {
  console.error("Server Error:", err.message || err);
  const status = err.statusCode || httpStatus.INTERNAL_SERVER_ERROR;
  res.status(status).json({
    message: status >= 500 ? "Internal Server Error" : "Request could not be processed",
  });
};
