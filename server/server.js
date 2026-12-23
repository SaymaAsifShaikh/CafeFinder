
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const path = require("path");

const placesRoutes = require("./routes/places");

dotenv.config();

const app = express();
app.disable("x-powered-by");
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.use(express.static(path.join(__dirname, "../public"), { maxAge: "1h" }));

app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "Cafe Finder API is running!",
        location: "Mumbai"
    });
});

app.use("/api/places", placesRoutes);

app.listen(PORT, () => {
    console.log(`Cafe Finder running at http://localhost:${PORT}`);
});
