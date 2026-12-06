import cors from "cors";
import express from "express";
import helmet from "helmet";
import env from "./config/env.js";
import apiRoutes from "./routes/index.js";

const app = express();
const trustedFrontendOrigin = new URL(env.FRONTEND_URL).origin;

if (env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

app.use(helmet());
app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true,
  })
);
app.use((req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();

  // Browser requests authenticated by cookies must originate from the configured frontend.
  const authorization = req.get("authorization") || "";
  if (authorization.startsWith("Bearer ")) return next();

  if (req.get("origin") !== trustedFrontendOrigin) {
    return res.status(403).json({
      success: false,
      message: "Request origin is not allowed",
    });
  }

  return next();
});
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

app.use("/api/v1", apiRoutes);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "Requested endpoint was not found",
  });
});

app.use((err, _req, res, _next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON request payload",
    });
  }

  if (err.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      message: "Request payload exceeds the 1mb limit",
    });
  }

  const statusCode =
    Number.isInteger(err.statusCode) && err.statusCode >= 400
      ? err.statusCode
      : 500;
  const message = err.publicMessage || "Internal server error";

  if (statusCode >= 500) {
    const diagnosticCode = err.cause?.code || err.code;
    console.error(
      `[Error ${statusCode}] ${err.message}${
        diagnosticCode ? ` (${diagnosticCode})` : ""
      }`
    );
  }

  const responseBody = {
    success: false,
    message,
  };

  if (statusCode < 500 && Array.isArray(err.details)) {
    responseBody.errors = err.details;
  }

  return res.status(statusCode).json(responseBody);
});

export default app;
