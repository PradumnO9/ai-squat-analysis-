import express from "express";
import cors from "cors";
import healthRoutes from "./routes/health.routes.js";
import videoRoutes from "./routes/video.routes.js";
import path from "node:path";

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  }),
);
app.use(express.json());

app.use("/api/health", healthRoutes);
app.use("/api/videos", videoRoutes);
app.use("/processed", express.static(path.resolve("processed")));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal server error",
  });
});

export default app;
