const express = require("express");
const router = express.Router();

const MUMBAI = { latitude: 19.076, longitude: 72.8777 };
const DEFAULT_RADIUS = 20000;
const CACHE_MS = 10 * 60 * 1000; // keep Google results for 10 minutes to save API quota
const cache = new Map();

// Sample data used ONLY when GOOGLE_MAPS_API_KEY is missing, so the UI can be developed without a key.
// These are fictional names. They are not real businesses.
const DEMO = [
  ["Demo Roastery", "Bandra West", 19.0596, 72.8295, 4.7, 2310, "cafe"],
  ["Sample Brew Lab", "Colaba", 18.9067, 72.8147, 4.5, 1280, "coffee_shop"],
  ["Example Espresso Bar", "Lower Parel", 18.9941, 72.8258, 4.6, 980, "cafe"],
  ["Placeholder Pour Over", "Powai", 19.1197, 72.9051, 4.3, 640, "coffee_shop"],
  ["Test Tin Coffee", "Andheri West", 19.1364, 72.8296, 4.4, 1510, "cafe"],
  ["Mock Beans & Books", "Juhu", 19.1075, 72.8263, 4.8, 410, "cafe"],
  ["Demo Daily Grind", "Fort", 18.9322, 72.8326, 4.2, 870, "coffee_shop"],
  ["Sample Sunrise Café", "Worli", 19.0176, 72.8156, 4.5, 720, "cafe"],
  ["Example Filter Kaapi", "Matunga", 19.0273, 72.8553, 4.6, 1890, "coffee_shop"],
  ["Placeholder Latte Lane", "Khar", 19.0728, 72.8365, 4.1, 355, "cafe"],
  ["Test Cold Brew Co.", "Goregaon", 19.1663, 72.8526, 4.0, 290, "coffee_shop"],
  ["Mock Mocha House", "Chembur", 19.0522, 72.9005, 4.4, 530, "cafe"]
].map(([name, area, latitude, longitude, rating, reviews, type], i) => ({
  id: `demo-${i}`,
  name,
  address: `${area}, Mumbai (demo data)`,
  location: { latitude, longitude },
  rating,
  reviews,
  status: "OPERATIONAL",
  type
}));

function num(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

// GET /api/places/nearby?lat=19.07&lng=72.87&radius=5000
router.get("/nearby", async (req, res) => {
  try {
    const latitude = num(req.query.lat, MUMBAI.latitude, -90, 90);
    const longitude = num(req.query.lng, MUMBAI.longitude, -180, 180);
    const radius = num(req.query.radius, DEFAULT_RADIUS, 500, 50000);
    const city = req.query.lat ? "Near you" : "Mumbai";

    const apiKey = process.env.GOOGLE_MAPS_API_KEY;

    if (!apiKey) {
      return res.json({ success: true, demo: true, city, count: DEMO.length, cafes: DEMO });
    }

    const key = `${latitude.toFixed(3)},${longitude.toFixed(3)},${radius}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.time < CACHE_MS) return res.json(hit.payload);

    const response = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": [
          "places.id",
          "places.displayName",
          "places.formattedAddress",
          "places.location",
          "places.rating",
          "places.userRatingCount",
          "places.businessStatus",
          "places.primaryType"
        ].join(",")
      },
      body: JSON.stringify({
        includedTypes: ["cafe"],
        maxResultCount: 20,
        rankPreference: "POPULARITY",
        locationRestriction: { circle: { center: { latitude, longitude }, radius } }
      })
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("Google Places error:", data);
      return res.status(response.status).json({
        success: false,
        message: data.error?.message || "Google Places request failed."
      });
    }

    const cafes = (data.places || [])
      .filter(place => ["cafe", "coffee_shop"].includes(place.primaryType))
      .map(place => ({
        id: place.id,
        name: place.displayName?.text || "Unnamed Cafe",
        address: place.formattedAddress || "Address unavailable",
        location: place.location,
        rating: place.rating ?? null,
        reviews: place.userRatingCount ?? 0,
        status: place.businessStatus || "UNKNOWN",
        type: place.primaryType || "cafe"
      }));

    const payload = { success: true, demo: false, city, count: cafes.length, cafes };
    cache.set(key, { time: Date.now(), payload });
    res.json(payload);
  } catch (error) {
    console.error("Server error:", error);
    res.status(500).json({ success: false, message: "Unable to fetch cafes." });
  }
});

module.exports = router;
