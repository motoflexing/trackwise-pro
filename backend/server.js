const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const connectDB = require("./src/config/db");
const authRoutes = require("./src/routes/authRoutes");
const tripRoutes = require("./src/routes/tripRoutes");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173,http://127.0.0.1:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

connectDB();

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("This frontend origin is not allowed by CORS."));
    },
    credentials: true
  })
);
app.use(express.json({ limit: "2mb" }));

app.get("/", (req, res) => {
  res.json({
    app: "TrackWise Pro",
    status: "running",
    message: "Field activity, delivery, and test-drive tracking API"
  });
});

app.get("/api/health", (req, res) => {
  res.json({ ok: true, service: "trackwise-pro-api" });
});

app.use("/api/auth", authRoutes);
app.use("/api/trips", tripRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({
    message: err.message || "Server error. Please try again."
  });
});

app.listen(PORT, () => {
  console.log(`TrackWise Pro API running on port ${PORT}`);
});
