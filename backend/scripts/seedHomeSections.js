require("dotenv").config({ path: require("path").resolve(__dirname, "../../.env") });
require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });

const mongoose = require("mongoose");
const HomePageSection = require("../models/HomePageSection");

async function seed() {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGO_URI / MONGODB_URI not found in environment");
  }

  await mongoose.connect(uri);
  console.log("Connected to MongoDB");

  const defaults = [
    {
      title: "Today's Deals",
      subtitle: "Handpicked savings for today",
      slug: "todays-deals",
      position: 0,
      isActive: true,
    },
    {
      title: "Trending Products",
      subtitle: "Most loved wellness essentials right now",
      slug: "trending-products",
      position: 1,
      isActive: true,
    },
    {
      title: "Editor's Choice",
      subtitle: "Handpicked favorites curated by our wellness experts",
      slug: "editors-choice",
      position: 2,
      isActive: true,
    },
  ];

  for (const def of defaults) {
    const existing = await HomePageSection.findOne({ slug: def.slug });
    if (!existing) {
      await HomePageSection.create({ ...def, products: [] });
      console.log(`Created empty section: ${def.title}`);
    } else {
      console.log(`Section already exists: ${def.title} (${existing.products.length} products)`);
    }
  }

  await mongoose.disconnect();
  console.log("Done.");
}

seed().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});
