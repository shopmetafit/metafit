const path = require("path");
const dotenv = require("dotenv");
// Load environment variables from backend/.env, metafit/.env, or cwd
dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config();
const express = require("express");
const cors = require("cors");
const connectDB = require("../config/db");
const trackingSync = require("../utils/tracking-sync");
const userRoutes = require("../routes/userRoutes");
const productRoutes = require("../routes/productRoutes");
const cartRoutes = require("../routes/cartRoutes");
const checkoutRoutes = require("../routes/checkoutRoutes");
const orderRoutes = require("../routes/orderRoutes");
const uploadRoutes = require("../routes/uploadRoutes");
const adminRoutes = require("../routes/adminRoutes");
const productAdminRoutes = require("../routes/productAdminRoutes");
const adminOrderRoutes = require("../routes/adminOrderRoutes");
const paymentRoutes = require("../routes/payments.routes");
const videoUploadRoute = require("../routes/videoUpload");
const contactRoutes = require("../routes/contactRoutes");
const otpRoutes = require("../routes/otpRoutes").default;
const shipmentRoutes = require("../routes/shipmentRoutes");
const adminShipmentRoutes = require("../routes/adminShipmentRoutes");
const blogRoutes = require("../routes/blogRoutes");
const vendorRoutes = require("../routes/vendorRoutes")
const productRequestRoutes = require("../routes/productRequestRoutes")
const couponRoutes = require("../routes/couponRoutes");
const referralAdminRoutes = require("../routes/referralAdminRoutes");
const referralStoreRoutes = require("../routes/referralStoreRoutes");
const referralRoutes = require("../routes/referralRoutes");
const adminCompatRoutes = require("../routes/adminCompatRoutes");
const adminProductRequestRoutes = require("../routes/adminProductRequestRoutes");
const sitemapRoutes = require("../routes/sitemapRoutes");
const feedRoutes = require("../routes/feedRoutes");
const homePageSectionRoutes = require("../routes/homePageSectionRoutes");
const reviewRoutes = require("../routes/reviewRoutes");
const addressRoutes = require("../routes/addressRoutes");
const aiRoutineRoutes = require("../routes/aiRoutineRoutes");
const ticketRoutes = require("../routes/ticketRoutes");
const adminTicketRoutes = require("../routes/adminTicketRoutes");
const compression = require("compression");

const app = express();
app.use(compression());

const allowedOrigins = [
  "http://localhost:3000",
  "http://localhost:3005",
  "http://localhost:5173",
  "https://metafit-a5ll.vercel.app",
  "https://metafit-omega.vercel.app",
  "https://partner.mwellnessbazaar.com",
  "https://mwellnessbazaar.com",
  "https://www.mwellnessbazaar.com",
  "http://metafitwellness.com",
  "https://role-management-frontend.vercel.app",
  "https://partner.metafitwellness.com"
];

app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (origin && allowedOrigins.includes(origin)) {
    res.header("Access-Control-Allow-Origin", origin);
    res.header("Vary", "Origin");
    res.header("Access-Control-Allow-Credentials", "true");
    res.header("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.header(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-Requested-With, x-auth-token"
    );
  }

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  return next();
});

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));


const PORT = process.env.PORT || 3000;

connectDB();

app.get("/", (req, res) => {
  res.send("Welcome Mwellnessbazar Its API");
})

app.use("/sitemap.xml", sitemapRoutes);
app.use("/feed.xml", feedRoutes);
app.use("/api/home-sections", homePageSectionRoutes);

// API Routes
app.use("/api/blogs", blogRoutes);

app.use("/api", paymentRoutes);
app.use("/api/users", userRoutes);
app.use("/api/products", productRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/checkout", checkoutRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/addresses", addressRoutes);
app.use("/api/shipment", shipmentRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/coupons", couponRoutes);
app.use("/api/store", referralStoreRoutes);
app.use("/api/referrals", referralRoutes);
app.use("/api", reviewRoutes);
app.use("/api/ai", aiRoutineRoutes);
app.use("/api/tickets", ticketRoutes);


//Admin
app.use("/api/admin/users", adminRoutes);
app.use("/api/admin/products", productAdminRoutes);
app.use("/api/admin/product-requests", adminProductRequestRoutes);
app.use("/api/admin/orders", adminOrderRoutes);
app.use("/api/admin/tickets", adminTicketRoutes);
app.use("/api/admin/shipment", adminShipmentRoutes);
app.use("/api/admin", referralAdminRoutes);
app.use("/api/auth", otpRoutes);



app.use("/api/upload", videoUploadRoute);
app.use("/api/vendor", vendorRoutes);
app.use("/api/vendor/product-requests", productRequestRoutes);
app.use("/admin/api/v2", adminCompatRoutes);


app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);

  // Start background tracking sync (only in production)
  if (process.env.NODE_ENV === "production") {
    trackingSync.start();
  }
});
