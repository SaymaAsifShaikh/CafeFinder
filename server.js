
const express = require("express");
const cors = require("cors");
const path = require("path");

const placesRoutes = require("./server/routes/places");

const app = express();

app.disable("x-powered-by");
app.use(cors());
app.use(express.json());

// API routes
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Cafe Finder API is running!",
    location: "Mumbai"
  });
});

app.use("/api/places", placesRoutes);

// Serve frontend
app.use(express.static(path.join(__dirname, "public")));

module.exports = app;
