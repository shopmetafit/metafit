const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const HomePageSection = require("../models/HomePageSection");
const Product = require("../models/Product");
const jwt = require("jsonwebtoken");
const { protect, admin } = require("../middleware/authMiddleware");

const verifyHomeSectionAdmin = async (req, res, next) => {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return res.status(401).json({ success: false, message: "Not authorized, no token" });
  }
  const secrets = [
    process.env.JWT_SECRET,
    process.env.METAFIT_ADMIN_SECRET_KEY,
    process.env.SECRET_KEY,
    "your_secret_key",
  ].filter(Boolean);

  for (const secret of secrets) {
    try {
      const decoded = jwt.verify(token, secret);
      const role = String(decoded?.role || decoded?.user?.role || "").toLowerCase();
      if (role === "admin" || role === "superadmin" || role === "subadmin" || role === "super_admin") {
        req.user = decoded;
        return next();
      }
    } catch {
      // try next secret
    }
  }
  return protect(req, res, () => admin(req, res, next));
};

const toSlug = (text = "") =>
  String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// PUBLIC: Get all active sections sorted by position, with active products sorted by position
router.get("/", async (_req, res) => {
  try {
    const sections = await HomePageSection.find({ isActive: true })
      .sort({ position: 1, createdAt: 1 })
      .populate({
        path: "products.productId",
        model: Product,
      })
      .lean();

    const formatted = sections.map((section) => {
      const validProducts = (section.products || [])
        .filter((item) => item.isActive !== false && item.productId && item.productId._id)
        .filter((item) => item.productId.isActive !== false && item.productId.status !== "inactive")
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        .map((item) => item.productId);

      return {
        _id: section._id,
        title: section.title,
        subtitle: section.subtitle || "",
        slug: section.slug,
        position: section.position,
        isActive: section.isActive,
        products: validProducts,
      };
    });

    return res.json({ success: true, sections: formatted });
  } catch (error) {
    console.error("[HomePageSection] Public fetch error:", error);
    return res.status(500).json({ success: false, message: "Failed to load home page sections" });
  }
});

// ADMIN: List all sections
router.get("/admin", verifyHomeSectionAdmin, async (_req, res) => {
  try {
    const sections = await HomePageSection.find({})
      .sort({ position: 1, createdAt: 1 })
      .populate({
        path: "products.productId",
        model: Product,
        select: "name slug price discountPrice images brand category stock status isActive variants",
      })
      .lean();

    return res.json({ success: true, sections });
  } catch (error) {
    console.error("[HomePageSection] Admin list error:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch sections" });
  }
});

// ADMIN: Create section
router.post("/admin", verifyHomeSectionAdmin, async (req, res) => {
  try {
    const title = String(req.body?.title || "").trim();
    const subtitle = String(req.body?.subtitle || "").trim();
    if (!title) {
      return res.status(400).json({ success: false, message: "Section title is required" });
    }
    const baseSlug = toSlug(req.body?.slug || title);
    const existing = await HomePageSection.findOne({ slug: baseSlug }).lean();
    const slug = existing ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;
    const count = await HomePageSection.countDocuments();
    const position = Number.isInteger(req.body?.position) ? req.body.position : count;

    const section = await HomePageSection.create({
      title,
      subtitle,
      slug,
      position,
      isActive: req.body?.isActive !== false,
      products: [],
    });

    return res.status(201).json({ success: true, section });
  } catch (error) {
    console.error("[HomePageSection] Create error:", error);
    return res.status(500).json({ success: false, message: "Failed to create section" });
  }
});

// ADMIN: Update section details
router.put("/admin/:id", verifyHomeSectionAdmin, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid section ID" });
    }
    const updates = {};
    if (typeof req.body?.title === "string" && req.body.title.trim()) {
      updates.title = req.body.title.trim();
    }
    if (typeof req.body?.subtitle === "string") {
      updates.subtitle = req.body.subtitle.trim();
    }
    if (typeof req.body?.isActive === "boolean") {
      updates.isActive = req.body.isActive;
    }
    if (Number.isInteger(req.body?.position) && req.body.position >= 0) {
      updates.position = req.body.position;
    }

    const section = await HomePageSection.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true });
    if (!section) {
      return res.status(404).json({ success: false, message: "Section not found" });
    }
    return res.json({ success: true, section });
  } catch (error) {
    console.error("[HomePageSection] Update error:", error);
    return res.status(500).json({ success: false, message: "Failed to update section" });
  }
});

// ADMIN: Delete section (never deletes original Product documents)
router.delete("/admin/:id", verifyHomeSectionAdmin, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid section ID" });
    }
    const deleted = await HomePageSection.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: "Section not found" });
    }
    return res.json({ success: true, message: "Section deleted" });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to delete section" });
  }
});

// ADMIN: Add product to section (prevents duplicates)
router.post("/admin/:id/products", verifyHomeSectionAdmin, async (req, res) => {
  try {
    const { productId } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(req.params.id) || !mongoose.Types.ObjectId.isValid(productId)) {
      return res.status(400).json({ success: false, message: "Invalid section or product ID" });
    }
    const section = await HomePageSection.findById(req.params.id);
    if (!section) {
      return res.status(404).json({ success: false, message: "Section not found" });
    }
    const alreadyExists = section.products.some((p) => String(p.productId) === String(productId));
    if (alreadyExists) {
      return res.status(409).json({ success: false, message: "Product is already in this section" });
    }
    const productExists = await Product.exists({ _id: productId });
    if (!productExists) {
      return res.status(404).json({ success: false, message: "Product not found" });
    }

    section.products.push({
      productId,
      position: section.products.length,
      isActive: true,
    });
    await section.save();
    return res.status(201).json({ success: true, section });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to add product to section" });
  }
});

// ADMIN: Remove product from section
router.delete("/admin/:id/products/:productId", verifyHomeSectionAdmin, async (req, res) => {
  try {
    const section = await HomePageSection.findById(req.params.id);
    if (!section) {
      return res.status(404).json({ success: false, message: "Section not found" });
    }
    section.products = section.products
      .filter((p) => String(p.productId) !== String(req.params.productId))
      .map((p, idx) => ({ productId: p.productId, position: idx, isActive: p.isActive }));
    await section.save();
    return res.json({ success: true, section });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to remove product" });
  }
});

// ADMIN: Reorder products inside a section (prevents duplicate positions & duplicate products)
router.put("/admin/:id/reorder-products", verifyHomeSectionAdmin, async (req, res) => {
  try {
    const list = Array.isArray(req.body?.products) ? req.body.products : null;
    if (!list) {
      return res.status(400).json({ success: false, message: "products array is required" });
    }
    const seenIds = new Set();
    const normalized = [];
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const pid = String(item.productId || item._id || "");
      if (!mongoose.Types.ObjectId.isValid(pid) || seenIds.has(pid)) continue;
      seenIds.add(pid);
      normalized.push({
        productId: pid,
        position: i,
        isActive: item.isActive !== false,
      });
    }
    const section = await HomePageSection.findByIdAndUpdate(
      req.params.id,
      { $set: { products: normalized } },
      { new: true }
    );
    if (!section) {
      return res.status(404).json({ success: false, message: "Section not found" });
    }
    return res.json({ success: true, section });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to reorder products" });
  }
});

// ADMIN: Reorder sections
router.put("/admin/reorder/sections", verifyHomeSectionAdmin, async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.sectionIds) ? req.body.sectionIds : [];
    await Promise.all(
      ids
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
        .map((id, index) =>
          HomePageSection.updateOne({ _id: id }, { $set: { position: index } })
        )
    );
    return res.json({ success: true, message: "Sections reordered" });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to reorder sections" });
  }
});

module.exports = router;
