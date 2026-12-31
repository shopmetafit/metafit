const mongoose = require("mongoose");

const sectionProductSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    position: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { _id: false }
);

const homePageSectionSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxLength: 100,
    },
    subtitle: {
      type: String,
      trim: true,
      default: "",
      maxLength: 250,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    position: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    products: {
      type: [sectionProductSchema],
      default: [],
    },
  },
  { timestamps: true }
);

homePageSectionSchema.index({ position: 1, isActive: 1 });

module.exports = mongoose.model("HomePageSection", homePageSectionSchema);
