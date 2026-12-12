const mongoose = require("mongoose");

const customerInboxItemSchema = new mongoose.Schema(
  {
    productId: { type: String, default: "" },
    name: { type: String, default: "" },
    price: { type: Number, default: 0 },
    quantity: { type: Number, default: 1 },
    image: { type: String, default: "" },
  },
  { _id: false }
);

const customerInboxSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, default: "", trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
    address: { type: String, default: "", trim: true },
    city: { type: String, default: "", trim: true },
    state: { type: String, default: "", trim: true },
    postalCode: { type: String, default: "", trim: true },
    items: { type: [customerInboxItemSchema], default: [] },
    totalAmount: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ["unpaid", "paid"],
      default: "unpaid",
      index: true,
    },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true }
);

customerInboxSchema.index({ status: 1, updatedAt: -1 });
customerInboxSchema.index({ phone: 1, status: 1 });

module.exports =
  mongoose.models.CustomerInbox ||
  mongoose.model("CustomerInbox", customerInboxSchema);
