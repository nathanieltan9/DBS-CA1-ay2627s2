require("dotenv").config();
const express = require("express");
const path = require("path");

const authRoutes = require("./routes/auth");
const productRoutes = require("./routes/products");
const reviewRoutes = require("./routes/reviews");
const commentRoutes = require("./routes/comments");
const salesRoutes = require("./routes/sales");
const { errorHandler } = require("./middleware/errorHandler");

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/product", productRoutes);
app.use("/api/review", reviewRoutes);
app.use("/api/comment", commentRoutes);
app.use("/api/admin", salesRoutes);
app.use("/api", (req, res) => {
  res.status(404).json({ success: false, message: "API endpoint not found." });
});

// Serve HTML pages
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "html", "login.html"));
});
app.get("/auth/login", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "html", "login.html"));
});
app.get("/auth/register", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "html", "register.html"));
});
app.get("/product/retrieve", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "html", "products.html"));
});
app.get("/review/create", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "html", "createReview.html"));
});
app.get("/review/retrieve/all", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "html", "myReviews.html"));
});
app.get("/review/update", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "html", "updateReview.html"));
});
app.get("/review/delete", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "html", "deleteReview.html"));
});
app.get("/admin/dashboard/salesOrderSummary", (req, res) => {
  res.sendFile(
    path.join(__dirname, "public", "html", "salesOrderSummary.html"),
  );
});

app.use(errorHandler);

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

module.exports = app;
