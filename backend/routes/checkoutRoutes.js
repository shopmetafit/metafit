const express = require("express");
const mongoose = require("mongoose");
const Product = require("../models/Product");
const Checkout = require("../models/Checkout");
const CustomerInbox = require("../models/CustomerInbox");
const Cart = require("../models/Cart");
const Order = require("../models/Order");
const Coupon = require("../models/Coupon");
const Vendor = require("../models/Vendor");
const ReferralAssignment = require("../models/ReferralAssignment");
const { protect, admin } = require("../middleware/authMiddleware");
const { processReferralPurchase } = require("../utils/referralUtils");
const router = express.Router();

const normalizeCode = (value) => String(value || "").trim().toUpperCase();

const isCouponCurrentlyValid = (coupon, now) => {
  if (!coupon) return false;
  if (coupon.isActive === false) return false;
  if (coupon.startsAt && now < coupon.startsAt) return false;
  if (coupon.endsAt && now > coupon.endsAt) return false;
  return true;
};

const computeCouponDiscount = (coupon, cartSubtotal, items) => {
  if (!coupon) return 0;
  if (!Number.isFinite(cartSubtotal) || cartSubtotal <= 0) return 0;

  const minOrderAmount = Number(coupon.minOrderAmount || 0);
  if (cartSubtotal < minOrderAmount) return 0;

  let applicableSubtotal = cartSubtotal;
  if (Array.isArray(coupon.applicableProducts) && coupon.applicableProducts.length > 0 && items && items.length > 0) {
    const applicableProductIds = coupon.applicableProducts.map(String);
    applicableSubtotal = items.reduce((sum, item) => {
      if (applicableProductIds.includes(String(item.productId))) {
        return sum + (Number(item.price || 0) * Number(item.quantity || 1));
      }
      return sum;
    }, 0);
    if (applicableSubtotal <= 0) return 0;
  }

  let discountAmount = 0;
  if (coupon.type === "percentage") {
    const percent = Number(coupon.value);
    if (!Number.isFinite(percent) || percent <= 0) return 0;
    discountAmount = (applicableSubtotal * percent) / 100;
    const cap = coupon.maxDiscountAmount === null || coupon.maxDiscountAmount === undefined
      ? null
      : Number(coupon.maxDiscountAmount);
    if (cap !== null && Number.isFinite(cap)) {
      discountAmount = Math.min(discountAmount, cap);
    }
  } else if (coupon.type === "fixed") {
    const amount = Number(coupon.value);
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    discountAmount = amount;
  } else {
    return 0;
  }

  return Math.max(0, Math.min(discountAmount, applicableSubtotal));
};

// @route POST / api/ checkout
// @desc Create a new checkout session
// @access Private

router.post("/", protect, async (req, res) => {
  const {
    checkoutItems,
    shippingAddress,
    paymentMethod,
    totalPrice,
    couponCode,
    customerName,
    customerPhone,
    customerEmail,
    productId,
    vendorId,
    assignedProductId,
    shareCode,
  } =
    req.body;
  if (!checkoutItems || checkoutItems.length === 0) {
    return res.status(400).json({ message: "No items in checkout" });
  }

  try {
    const productIds = checkoutItems.map(item => item.productId);
    const products = await Product.find({ _id: { $in: productIds } }).lean();
    const productMap = new Map(products.map(p => [String(p._id), p]));

    let itemsTotal = 0;
    let deliveryCharge = 0;

    checkoutItems.forEach(item => {
      const product = productMap.get(String(item.productId));
      const qty = Number(item.quantity || 1);
      const price = Number(item.price || 0);
      let shipping = Number(product?.shippingCharge || 100);
      
      const city = shippingAddress?.city?.trim().toLowerCase();
      if (city && product?.freeShippingCities && product.freeShippingCities.length > 0) {
        const match = product.freeShippingCities.some(c => c.trim().toLowerCase() === city);
        if (match) {
          shipping = Number(product?.localShippingCharge ?? 0);
        }
      }
      
      itemsTotal += (price * qty);
      deliveryCharge += (shipping * qty);
    });
    
    const code = normalizeCode(couponCode);
    let discountAmount = 0;

    if (code) {
      const coupon = await Coupon.findOne({ code }).lean();
      if (!coupon) {
        return res.status(400).json({ message: "Invalid coupon code" });
      }

      const now = new Date();
      if (!isCouponCurrentlyValid(coupon, now)) {
        return res.status(400).json({ message: "Coupon is not valid at this time" });
      }

      const usageLimit =
        coupon.usageLimit === null || coupon.usageLimit === undefined ? null : Number(coupon.usageLimit);
      const usedCount = Number(coupon.usedCount || 0);
      if (usageLimit !== null && usedCount >= usageLimit) {
        return res.status(400).json({ message: "Coupon usage limit reached" });
      }

      if (Array.isArray(coupon.applicableProducts) && coupon.applicableProducts.length > 0) {
        const hasApplicableProduct = productIds.some(pid => 
          coupon.applicableProducts.map(String).includes(String(pid))
        );
        if (!hasApplicableProduct) {
          return res.status(400).json({ message: "Coupon is not applicable to any product in your cart" });
        }
      }

      discountAmount = computeCouponDiscount(coupon, itemsTotal, checkoutItems);

      if (discountAmount <= 0) {
        const minOrderAmount = Number(coupon.minOrderAmount || 0);
        if (itemsTotal < minOrderAmount) {
          return res.status(400).json({ message: `Minimum order amount is ₹${minOrderAmount}` });
        }
      }
    }

    // 3% handling/service fee on product amount (excluding shipping)
    const serviceFee = Math.round(itemsTotal * 0.03);

    // Use calculated total with service fee and delivery charge (ignore frontend price)
    const correctTotal = Math.round(Math.max(itemsTotal + serviceFee + deliveryCharge - discountAmount, 0));

    // create a new checkout session
    const newCheckout = await Checkout.create({
      user: req.user._id,
      checkoutItems,
      shippingAddress,
      paymentMethod,
      totalPrice: correctTotal,
      serviceFee,
      deliveryCharge,
      couponCode: code,
      couponDiscount: discountAmount,
      paymentStatus: "Pending",
      isPaid: false,
      customerName: String(customerName || "").trim(),
      customerPhone: String(customerPhone || "").trim(),
      customerEmail: String(customerEmail || req.user?.email || "").trim().toLowerCase(),
      referral: vendorId
        ? {
            productId: productId || null,
            vendorId,
            assignedProductId: String(assignedProductId || "").trim(),
            shareCode: String(shareCode || "STORE-LINK").trim().toUpperCase(),
          }
        : req.body.referral?.vendorId
          ? {
              productId: req.body.referral.productId || null,
              vendorId: req.body.referral.vendorId,
              assignedProductId: String(req.body.referral.assignedProductId || "").trim(),
              shareCode: String(req.body.referral.shareCode || "STORE-LINK").trim().toUpperCase(),
            }
          : undefined,
    });
    // console.log(`Checkout created for user : ${req.user._id}`);
    res.status(201).json(newCheckout);
  } catch (error) {
    console.error("Error creating checkout session", error);
    res.status(500).json({ message: "Server error" });
  }
});

// @route POST / api/ checkout/:id/pay
// @desc update checkout to mark as paid after successful payment
// @access Private
router.put("/:id/pay", protect, async (req, res) => {
  const { paymentStatus, paymentDetails } = req.body;
  // console.log(paymentDetails);
  try {
    const checkout = await Checkout.findById(req.params.id);
    if (!checkout) {
      res.status(404).json({ message: "Checkout not found" });
    }
    if (paymentStatus === "paid") {
      checkout.isPaid = true;
      checkout.paymentStatus = paymentStatus;
      checkout.paymentDetails = paymentDetails;
      checkout.paidAt = Date.now();
      await checkout.save();
      res.status(201).json(checkout);
    } else {
      res.status(404).json({ message: "Invalid payment status" });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});

// @route POST / api/ checkout/:id/finalised
// @desc finalize checkout and convert to an order after payment confirmation
// @access Private
router.post("/:id/finalize", protect, async (req, res) => {
  try {
    const checkout = await Checkout.findById(req.params.id);
    if (!checkout) {
      res.status(404).json({ message: "Checkout not found" });
    }
    if (checkout.isFinalized) {
      return res.status(400).json({ message: "Checkout already finalized" });
    }
    if (checkout.isPaid) {
      // create final order based on checkout details
      const finalOrder = await Order.create({
        user: checkout.user,
        checkoutId: checkout._id,
        orderItems: checkout.checkoutItems,
        shippingAddress: checkout.shippingAddress,
        paymentMethod: checkout.paymentMethod,
        totalPrice: checkout.totalPrice,
        serviceFee: checkout.serviceFee || 0,
        deliveryCharge: checkout.deliveryCharge,
        couponCode: checkout.couponCode || "",
        couponDiscount: checkout.couponDiscount || 0,
        isPaid: true,
        paidAt: checkout.paidAt,
        isDelivered: false,
        paymentStatus: "paid",
        paymentId: checkout.paymentDetails?.payment_id || checkout.paymentDetails?.paymentReference || null,
        paymentDetails: checkout.paymentDetails,
        customerName: checkout.customerName || "",
        customerPhone: checkout.customerPhone || "",
        customerEmail: checkout.customerEmail || "",
        referral: checkout.referral,
      });
      // mark the checkout as finalized
      (checkout.isFinalized = true), (checkout.finalizedAt = Date.now());
      await checkout.save();

      if (checkout.couponCode && checkout.couponDiscount > 0) {
        await Coupon.findOneAndUpdate(
          { code: normalizeCode(checkout.couponCode) },
          { $inc: { usedCount: 1 } }
        ).catch(() => null);
      }
      if (Array.isArray(checkout.checkoutItems) && checkout.checkoutItems.length > 0) {
        for (const item of checkout.checkoutItems) {
          if (item.productId) {
            const qty = Number(item.quantity || 1);
            try {
              const updatedP = await Product.findByIdAndUpdate(
                item.productId,
                { $inc: { countInStock: -qty, soldCount: qty } },
                { new: true }
              );
              if (updatedP && (updatedP.soldCount || 0) >= 10 && !updatedP.isBestSeller) {
                updatedP.isBestSeller = true;
                await updatedP.save();
              }
            } catch (err) {}
          }
        }
      }

      // Delete the cart associated with the user
      await Cart.findOneAndDelete({ user: checkout.user });

      if (checkout.referral?.vendorId) {
        const vendorId = checkout.referral.vendorId;

        for (const item of checkout.checkoutItems) {
          const productId = String(item.productId);
          const orConditions = [{ externalVendorId: String(vendorId) }];
          if (mongoose.Types.ObjectId.isValid(vendorId)) {
            orConditions.push({ vendorId: new mongoose.Types.ObjectId(vendorId) });
          }

          let assignment = await ReferralAssignment.findOne({
            productId,
            isActive: true,
            assignmentStatus: "assigned",
            $or: orConditions,
          });

          if (!assignment) {
            let vendorInfo = null;
            if (mongoose.Types.ObjectId.isValid(vendorId)) {
              vendorInfo = await Vendor.findById(vendorId).lean();
            } else {
              vendorInfo = await Vendor.findOne({
                $or: [{ vendorId: vendorId }, { externalVendorId: vendorId }]
              }).lean();
            }

            if (vendorInfo) {
              const vendorSnapshotObj = {
                mentorId: vendorId,
                name: vendorInfo?.vendorName || vendorInfo?.businessName || "Partner",
                email: vendorInfo?.email || "",
                phone: vendorInfo?.phone || "",
                role: vendorInfo?.role || "vendor",
              };

              const normalizeCodeSegment = (value, fallback) => {
                const normalized = String(value || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
                return normalized || fallback;
              };
              const vendorPart = normalizeCodeSegment(vendorId, "VEND").slice(-4);
              const productPart = normalizeCodeSegment(productId, "PROD").slice(-4);
              
              assignment = await ReferralAssignment.findOneAndUpdate(
                {
                  productId: productId,
                  $or: orConditions
                },
                {
                  $setOnInsert: {
                    vendorId: mongoose.Types.ObjectId.isValid(vendorId) ? vendorId : null,
                    externalVendorId: vendorId,
                    vendorSnapshot: vendorSnapshotObj,
                    assignedProductId: `AP-${vendorPart}-${productPart}`,
                    shareCode: `MWREF-${vendorPart}-${productPart}`,
                    refCode: `REF-${vendorPart}-${productPart}`,
                    commissionType: "percentage",
                    commissionValue: 10,
                    isActive: true,
                    assignmentStatus: "assigned",
                    isAssignedToAll: true,
                  }
                },
                { new: true, upsert: true }
              );
            }
          }

          if (assignment) {
            await processReferralPurchase({
              orderId: String(finalOrder._id),
              orderObjectId: finalOrder._id,
              productId: item.productId,
              vendorId: vendorId,
              assignedProductId: assignment.assignedProductId,
              shareCode: assignment.shareCode,
              customerName: checkout.customerName,
              customerPhone: checkout.customerPhone,
              customerEmail: checkout.customerEmail,
              qty: item.quantity || 1,
              orderAmount: Number(item.price || 0) * Number(item.quantity || 1),
              paymentStatus: "paid",
              paymentReference:
                checkout.paymentDetails?.payment_id ||
                checkout.paymentDetails?.paymentReference ||
                "",
              source: "metafit-checkout",
              metadata: {
                checkoutId: checkout._id,
              },
            });
          }
        }
      }
      await CustomerInbox.updateMany(
        {
          status: "unpaid",
          $or: [
            ...(finalOrder.customerPhone ? [{ phone: String(finalOrder.customerPhone).replace(/\D/g, "").slice(-10) }] : []),
            ...(finalOrder.customerEmail ? [{ email: String(finalOrder.customerEmail).trim().toLowerCase() }] : []),
          ],
        },
        { $set: { status: "paid", paidAt: new Date() } }
      ).catch(() => {});

      res.status(201).json(finalOrder);
    } else {
      res.status(400).json({ message: "Checkout is not paid" });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});

// Public: Save / update unpaid checkout lead into Customer Inbox
router.post("/customer-inbox/lead", async (req, res) => {
  try {
    const body = req.body || {};
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const rawDigits = String(body.phone || "").replace(/\D/g, "");
    const phone = rawDigits.length > 10 ? rawDigits.slice(-10) : rawDigits;

    if (!name || phone.length < 10) {
      return res.status(400).json({
        success: false,
        message: "Valid name and 10-digit phone number are required",
      });
    }

    const items = Array.isArray(body.items)
      ? body.items.map((item) => ({
          productId: String(item.productId || ""),
          name: String(item.name || ""),
          price: Number(item.price || 0),
          quantity: Number(item.quantity || 1),
          image: String(item.image || ""),
        }))
      : [];

    const doc = await CustomerInbox.findOneAndUpdate(
      { phone, status: "unpaid" },
      {
        $set: {
          name,
          email,
          phone,
          address: String(body.address || "").trim(),
          city: String(body.city || "").trim(),
          state: String(body.state || "").trim(),
          postalCode: String(body.postalCode || "").trim(),
          items,
          totalAmount: Number(body.totalAmount || 0),
          status: "unpaid",
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.status(200).json({ success: true, data: doc });
  } catch (err) {
    console.error("[CustomerInbox] Lead save error:", err?.message || err);
    return res.status(500).json({ success: false, message: "Failed to save lead" });
  }
});

module.exports = router;
