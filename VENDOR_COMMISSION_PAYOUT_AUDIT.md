# M Wellness Bazaar — Vendor Commission & Payout Flow Audit Report

**Audit Mode:** Strict Read-Only Technical & Financial Systems Audit  
**Workspace Inspected:** `c:/Users/dell/OneDrive/Desktop/m bazaar/metafit`  
**Modules Audited:**
- `admin/mwellnessbazaar-admin` — Next.js Admin & Vendor Dashboard
- `admin/mwellnessbazaar-admin-services` — Express + TypeScript Admin & Settlement Backend (port 5001)
- `backend` — Express + JavaScript Customer Storefront, Checkout, Razorpay, Referral & Vendor Backend (port 3000)
- `frontend` — React/Vite Customer Storefront & Legacy Vendor UI

> **Database & Secret Boundary Notice:** Live MongoDB queries, live API execution, and environment secret inspection were **not** executed in this read-only audit. All code-level schemas, formulas, routes, UI behaviors, and control-flow defects reported below are **code-verified** directly from repository source files. Runtime DB values (live vendor lists, product lists, active order balances, and ledger discrepancies) are explicitly marked **Unverified (Live DB Access Required)**, and exact read-only MongoDB queries and Admin API endpoints are provided in Phases 2, 3, and 8.

---

## Executive Verdict

The M Wellness Bazaar marketplace has **severe financial integrity, accounting, and settlement synchronization defects**. There is **no single source of truth** for commission calculation, gateway fee allocation, coupon discount absorption, shipping payout, referral deduction, or settlement state:

1. **Product Commission Config Split & Silent UI Overwrite (`10%` Default Trap):** `Product.platformCommission` has no Mongoose schema default, while `Vendor.platformCommission` defaults to `10`. Neither the Create Product form ([products/new/page.tsx](file:///c:/Users/dell/OneDrive/Desktop/m%20bazaar/metafit/admin/mwellnessbazaar-admin/app/products/new/page.tsx)) nor the Edit Product form ([products/[id]/page.tsx](file:///c:/Users/dell/OneDrive/Desktop/m%20bazaar/metafit/admin/mwellnessbazaar-admin/app/products/[id]/page.tsx)) renders a `platformCommission` input field in Steps 1–7, yet both submit handlers (`new/page.tsx:781`, `products/[id]/page.tsx:942`) silently send `10` whenever `form.platformCommission` is empty! Meanwhile, `vendorController.ts` (`getVendors` and `settleVendorPayouts`) ignores `Vendor.platformCommission` completely (`productDoc.platformCommission ?? 10`), whereas `orderController.ts` (`getOrderById`) uses `product.platformCommission ?? vendor.platformCommission ?? 10`.
2. **Five+ Contradictory Commission/Payout Formulas Across Services:** Settlement payouts (`vendorController.ts`), Order Detail breakdowns (`orderController.ts` `payoutBreakdown`), Order item payouts (`orderController.ts`), Vendor Order list totals (`orderController.ts` `getOrders`), and Referral payouts (`referralUtils.js` vs `orderController.ts` vs `referralController.ts` vs Admin UI preview) compute materially different Rupee amounts on the exact same order.
3. **Pre-Coupon Commission & Payout Inflation (Platform Loss Vector):** Customer `totalPrice` deducts `couponDiscount` at checkout, but both `vendorController.ts` and `orderController.ts` compute vendor payout and platform commission on pre-coupon `price * qty`. With large coupons, owed vendor payouts exceed total cash collected from the customer.
4. **Multi-Vendor Order Settlement Corruption:** `Order.vendorPayoutStatus` is a single top-level field on `Order` rather than per-vendor in `vendorFulfillments`. Settling Vendor A in full (`settleVendorPayouts`) runs `Order.updateMany` to set `vendorPayoutStatus: "paid"` on the entire order, prematurely marking Vendor B's unpaid items in the same order as `"paid"`.
5. **No Settlement Ledger, No Razorpay GST Recovery, No Post-Delivery Refund Reversal, and Hardcoded Dashboard Metrics:** There is no `Payout`/`Settlement`/`CommissionLedger` collection, Razorpay Route transfers (`razorpayService.ts`) have no idempotency key and execute before DB persistence, the 18% GST on Razorpay's 2% PG fee is unrecovered, `Order` schemas drift between `backend` (JS) and `admin-services` (TS), and `dashboardController.ts` fabricates `topVendors` revenue/commission figures and estimates profit via a hardcoded `0.1745` multiplier.

---

## Phase 1 – Vendor Commission Settings

### Summary Answers (1–9)

| # | Question | Verified Answer |
|---|---|---|
| 1 | **Configured globally or individually?** | **Hybrid (per-vendor default + per-product override + hardcoded `10%` / `15%` fallbacks).** There is **no** global/platform commission settings collection or admin settings page; instead, `10%` is hardcoded as fallback across schemas, controllers, UI, and agreement templates (and `15%` is hardcoded in `referralUtils.js` and `referralController.ts`). |
| 2 | **Can different vendors have different commission percentages?** | **Yes** in the `Vendor` schema (`platformCommission`, default `10`) and admin vendor modals (`vendors/page.tsx`). **However, `vendorController.ts` (`getVendors` and `settleVendorPayouts`) ignores `Vendor.platformCommission`**, so custom vendor rates fail to propagate during settlement unless copied onto each `Product.platformCommission`. |
| 3 | **Can different products of the same vendor have different commissions?** | **Yes** at the schema/API level (`Product.platformCommission`). **However**, the Admin Product Create/Edit UI ([new/page.tsx](file:///c:/Users/dell/OneDrive/Desktop/m%20bazaar/metafit/admin/mwellnessbazaar-admin/app/products/new/page.tsx), `[id]/page.tsx`) exposes **no input field** to edit `platformCommission`, and auto-populates `10` if blank on submit. |
| 4 | **Where is commission stored?** | Three places (without ledger synchronization): (a) `Vendor.platformCommission` (`vendors` collection), (b) `Product.platformCommission` + `Product.referralCommissionPercentage` (`products` collection), and (c) `ReferralAssignment` / `VendorProductAssignment` (`vendor_product_assignments`) and `ReferralPurchase` (`referralpurchases`). **Order items do not snapshot `platformCommission` at purchase time** (`backend/models/Order.js` has no `platformFeeAmount` or `vendorNetPayout`). |
| 5 | **What happens when commission is not configured?** | `Vendor.platformCommission` defaults to `10` at Mongoose schema level. `Product.platformCommission` has **no** schema default (`undefined` if omitted via direct DB write or `backend` API): `orderController.ts` falls back `product ?? vendor ?? 10`; `vendorController.ts` falls back `product ?? 10` (skipping vendor); `referralUtils.js` hardcodes `15`. |
| 6 | **What is the default commission percentage?** | **`10%`** for platform commission in `Vendor` schemas, `vendorController.ts`, `orderController.ts`, `productController.ts`, `documents.ts`, and `products/new` + `[id]` UI. **`15%`** hardcoded for platform cut in `referralUtils.js` (`computeCommissionAmount`) and `referralController.ts` fallback. **`0%`** default for `referralCommissionPercentage` in `admin-services/src/models/product.ts` (though `products/new/page.tsx:183` defaults `referralCommissionPercentage` state to `"12"`). |
| 7 | **Priority when multiple configs exist?** | Inconsistent by code path:<br>- **`orderController.ts` (`getOrderById:1256`)**: `Product.platformCommission ?? Vendor.platformCommission ?? 10`<br>- **`productController.ts` (`:398, :661`)**: `Product.platformCommission ?? Vendor.platformCommission ?? 10`<br>- **`vendorController.ts` (`getVendors:101`, `settleVendorPayouts:740`)**: `Product.platformCommission ?? 10` (Vendor setting skipped!)<br>- **`referralUtils.js` (`computeCommissionAmount:8`)**: `15%` always (both Product and Vendor settings ignored!) |
| 8 | **Can an admin change commission after a product is published?** | **Yes** on the Vendor record (via `vendors/page.tsx` / `updateVendorDetails`) and via API on `Product.platformCommission`. However, there is no `platformCommission` input in the Admin Edit Product UI (`products/[id]/page.tsx`) or Product Request diff (`COMPARE_FIELDS` in `product-requests/page.tsx:71-99`), and `sendVendorMail` (`vendorController.ts:538-577`) accepts `platformCommission` for the DOCX MOU email without saving it to `Vendor`! |
| 9 | **Does a commission update affect existing orders or only new orders?** | **Retroactively affects ALL existing unsettled AND already-delivered orders!** Because `backend/models/Order.js` does not snapshot `platformCommission`, `platformFeeAmount`, or `vendorNetPayout` at order creation, every read in `getVendors`, `settleVendorPayouts`, and `getOrderById` joins `Product` (and/or `Vendor`) dynamically at read/settlement time. Changing a product's or vendor's commission today retroactively alters payout amounts for historical orders. |

### Exact File Paths, Models, Functions & Line Numbers

- **Vendor Schema (`admin-services`):** `admin/mwellnessbazaar-admin-services/src/models/vendor.ts:52, 63-64` — `platformCommission: { type: Number, default: 10 }`, `partialPayoutAmount: { type: Number, default: 0, min: 0 }`, `razorpayAccountId`.
- **Vendor Schema (`backend`):** `backend/models/Vendor.js:37` — `platformCommission: { type: Number, default: 10 }` (missing `partialPayoutAmount`, `razorpayAccountId`, `"disabled"` status).
- **Product Schema (`admin-services`):** `admin/mwellnessbazaar-admin-services/src/models/product.ts:70` — `platformCommission: { type: Number }` (no default); `isReferralEnabled`, `referralCommissionPercentage` (default `0`).
- **Product Schema (`backend`):** `backend/models/Product.js:80-82` — `platformCommission: { type: Number }` (no default); lacks referral fields.
- **Category Schema/Controller:** `admin/mwellnessbazaar-admin-services/src/controllers/categoryController.ts:1-67` & `admin/mwellnessbazaar-admin/app/categories/page.tsx:1-100` — **No category-wise commission exists** (`Category` only holds `name` and `subCategories`).
- **Admin Vendor & Commission Config (`admin-services`):**
  - `vendorController.ts:89-108` (`getVendors`), `:538-577` (`sendVendorMail`), `:717-837` (`settleVendorPayouts`).
  - `utils/documents.ts:29` (`generateVendorAgreement`) — falls back `vendor.platformCommission || 10`.
- **Admin Product Commission Resolution (`admin-services`):**
  - `productController.ts:398, 661` (`product.platformCommission ?? product.vendorId?.platformCommission ?? 10`).
- **Admin UI Product Forms:**
  - `admin/mwellnessbazaar-admin/app/products/new/page.tsx:156` (state `platformCommission: ""`), `:781` (submit sends `form.platformCommission && form.platformCommission.trim() ? Number(form.platformCommission) : 10`), `:1850` (Step 7 breakdown uses `Number(form.platformCommission) || 10`). **No form input exists in Steps 1–7.**
  - `admin/mwellnessbazaar-admin/app/products/[id]/page.tsx:229` (state `platformCommission: ""`), `:942` (submit sends `form.platformCommission && form.platformCommission.trim() ? Number(form.platformCommission) : 10`), `:2043` (Step 7 breakdown uses `Number(form.platformCommission) || 10`). **No form input exists in Steps 1–7.**
- **Admin Product Requests Comparison UI:**
  - `admin/mwellnessbazaar-admin/app/product-requests/page.tsx:71-99` (`COMPARE_FIELDS`) — shows `referralCommissionPercentage`, omits `platformCommission` entirely.

---

## Phase 2 – Vendor-Wise Commission Report

### Status: Live DB Access Unavailable (Read-Only Audit)

Per audit rules, vendor names, IDs, and commission rates are **not** invented or extrapolated. How each column is resolved from source code:
- **Commission Source & Priority:** On the Vendor management screen, `Vendor.platformCommission` (default `10`). During payout/settlement (`vendorController.ts:101, 740`), the effective rate comes **only** from `Product.platformCommission ?? 10`, bypassing `Vendor.platformCommission`. During Order Detail viewing (`orderController.ts:1256`), it comes from `Product.platformCommission ?? Vendor.platformCommission ?? 10`.
- **Override Type:** `Vendor-Level` (`vendors.platformCommission`) vs. `Product-Level` (`products.platformCommission`) vs. `Fallback (10%)`.

### Vendor Report Template (Populate via Phase 8 Read-Only Query / Admin API)

| Vendor | Vendor ID | Commission Source | Commission % | Override Type | Verification Status |
|---|---|---|---|---|---|
| `<Pending Live DB Query>` | `<Vendor._id>` | `Vendor.platformCommission` (Admin UI) vs `Product.platformCommission` (Settlement) | `<Number \| default 10>` | `Vendor-Level / Product-Level / Default 10%` | Unverified (Live DB Access Required) |

### Read-Only Retrieval Commands (Exact)

1. **Admin API Endpoint (`admin-services`):** `GET /api/admin/vendors` (routed to `vendorController.ts` `getVendors`, returns `platformCommission`, `pendingPayout`, `upcomingPayout`, `settledPayout`, `partialPayoutAmount`, `razorpayAccountId`).
2. **Read-Only MongoDB Query (Anomaly Detection):**
   ```javascript
   // Check vendors with missing, zero, negative/over-100, or product-conflicting commission
   db.vendors.aggregate([
     {
       $lookup: {
         from: "products",
         let: { vid: "$_id" },
         pipeline: [
           { $match: { $expr: { $or: [{ $eq: ["$vendorId", "$$vid"] }, { $eq: ["$vendorUserId", "$$vid"] }] } } },
           { $project: { name: 1, sku: 1, platformCommission: 1 } }
         ],
         as: "products"
       }
     },
     {
       $project: {
         vendorName: 1,
         businessName: 1,
         status: 1,
         vendorCommission: "$platformCommission",
         razorpayAccountId: 1,
         partialPayoutAmount: 1,
         missingVendorCommission: { $eq: [{ $ifNull: ["$platformCommission", null] }, null] },
         zeroOrInvalidVendorCommission: {
           $or: [
             { $lte: ["$platformCommission", 0] },
             { $gt: ["$platformCommission", 100] }
           ]
         },
         distinctProductCommissions: { $setUnion: ["$products.platformCommission", []] },
         conflictingProducts: {
           $filter: {
             input: "$products",
             as: "p",
             cond: {
               $and: [
                 { $ne: [{ $ifNull: ["$$p.platformCommission", null] }, null] },
                 { $ne: ["$$p.platformCommission", "$platformCommission"] }
               ]
             }
           }
         }
       }
     }
   ]);
   ```

### Code-Identified Vendor Anomaly Risks
- **Missing Commission:** Any vendor created before `platformCommission` was added to `Vendor` without a backfill relies on `$ifNull(..., 10)` in `vendorController.ts` only if products also lack commission; `backend` queries without `$ifNull` receive `undefined`.
- **Zero / Invalid Commission:** Neither `Vendor` (`vendor.ts:52`, `Vendor.js:37`) nor `Product` (`product.ts:70`, `Product.js:80`) defines `min: 0` or `max: 100` validation on `platformCommission`! A value `< 0` would increase vendor payout above 100% of gross; a value `> 100` zeroes out payout via `$max: [0, ...]`.
- **Conflicting Global vs Vendor vs Product Settings:** Because `products/new` and `products/[id]` forms default empty `platformCommission` to `10` (`:781`, `:942`) on submit, editing any product of a vendor whose rate is e.g. `15%` silently pins `Product.platformCommission = 10`, overriding the vendor rate.
- **MOU Email vs DB Mismatch:** `sendVendorMail` (`vendorController.ts:538-577`) allows admin to type any `platformCommission` into the email agreement DOCX without persisting it to `Vendor.platformCommission`.

---

## Phase 3 – Product-Wise Commission Audit

### Answers (1–7)

1. **How a product gets assigned to a vendor:**
   - **Direct Admin Creation/Edit:** Admin selects a vendor in Step 1 (`vendorUserId` -> backend resolves `Vendor` and sets `vendorId`, `vendorUserId`, `createdBy: "VENDOR"`).
   - **Product Transfer Page:** `admin/mwellnessbazaar-admin/app/productsTransfer/page.tsx` reassigns selected products to a target vendor (`vendorId` / `vendorUserId`).
   - **Vendor Product Request Flow:** Vendor submits a create/update request via `/api/vendor/product-requests` (backend JS or admin-services `productRequestController.ts`). When admin approves in `product-requests/page.tsx`, product is created/updated with vendor ownership.
   - **Order-Time Ownership Fallback:** `backend/utils/vendorOwnershipResolver.js` resolves vendor via `product.vendorId || product.vendorUserId || Brand/Vendor match`.
2. **How commission is associated with each product:**
   - Stored directly on `Product.platformCommission` (optional `Number`) and `Product.referralCommissionPercentage` (optional `Number`, `admin-services` TS schema only).
   - **Frontend/Backend Split Trap:** `backend/models/Product.js` does **not** define `isReferralEnabled` or `referralCommissionPercentage`, yet `products/new` sends both on creation (`new/page.tsx:822-823`).
3. **Does product-specific commission override vendor commission?**
   - **Yes in `orderController.ts:1256` & `productController.ts:398, 661`**: `product?.platformCommission ?? product?.vendorId?.platformCommission ?? 10`.
   - **No fallback to vendor in `vendorController.ts:101, 740`**: uses `productDoc.platformCommission ?? 10` directly — `Vendor.platformCommission` is never even joined or read during settlement!
4. **Is commission calculated using MRP, selling price, or discounted price?**
   - **Effective item unit price (`orderItems.price * qty`)**, which at checkout is set to the customer selling price (`discountPrice` if lower/present, or selected size/variant discounted price, otherwise `price`/MRP). MRP (`Product.price` when `discountPrice` is set) is **not** used as the commission base in `vendorController.ts` or `orderController.ts`. *(Note: `products/[id]/page.tsx:2042` & `new/page.tsx:1849` Step 7 UI preview uses `Number(form.discountPrice || form.price)`).*
5. **Is GST included in the commission calculation base?**
   - **No separate tax/GST breakdown exists anywhere in `Order`, `Checkout`, `Product`, `payments.controller.js`, `vendorController.ts`, or `orderController.ts`.** Whatever tax-inclusive selling price is stored in `orderItems.price` is treated directly as `gross` / `productsTotal`. Conversely, **18% GST on Razorpay's 2% gateway fee is completely missing** from deductions.
6. **Are product discounts and coupon discounts considered?**
   - **Product discounts (`discountPrice`):** Yes — `orderItems.price` reflects the product's discounted selling price.
   - **Coupon discounts (`Order.couponDiscount`):** **NO!** Checkout subtracts `couponDiscount` from `Order.totalPrice`, **but both `vendorController.ts` and `orderController.ts` compute commission and vendor payout on `orderItems.price * qty` (pre-coupon).** Only `orderController.ts`'s `razorpayFeeAmount` (2% of `order.totalPrice`) indirectly reflects the reduced `totalPrice`.
7. **Do frontend and backend use the same commission configuration?**
   - **No.**
     - Product Create/Edit Step 7 preview (`new/page.tsx:1849-1855`, `[id]/page.tsx:2042-2048`): `platformCommRate = Number(form.platformCommission) || 10` (note `|| 10` treats `0%` as `10%`!), NO 2% Razorpay fee deducted, referral calculated as `% of (sellingPrice - platformFee)`.
     - Storefront Checkout (`Checkout.jsx`): Does not compute or display vendor commission; adds `3%` `serviceFee`.
     - Admin Settlement (`vendorController.ts`): `Product.platformCommission ?? 10`, deducts `2%` PG fee on item gross, excludes referral deductions from vendor net, excludes shipping.
     - Admin Order Detail (`orderController.ts`): `Product.platformCommission ?? Vendor.platformCommission ?? 10`, deducts `2%` of customer `totalPrice` from `productsTotal`, adds `deliveryCharge`, computes referral as `% of totalPlatformFeeAmount` in the summary.
     - Referral Engine (`backend/utils/referralUtils.js`): Hardcodes `15%` platform cut regardless of frontend Step 7 or backend DB fields.

### Product-Wise Report Template (Populate via Phase 8 Read-Only Query / Admin API)

| Product | Vendor | Selling Price | Commission Source | Commission % | Expected Commission |
|---|---|---:|---|---:|---:|
| `<Pending Live DB Query>` | `<Vendor Name>` | `<₹ discountPrice \| price>` | `Product.platformCommission` / `Vendor.platformCommission` / `Fallback 10%` | `<%>` | `<₹ SellingPrice * %>` |

---

## Phase 4 – Complete Order-to-Payout Flow

| # | Stage | Frontend Component | Backend Controller / File | API Endpoint | DB Model / Collection | Relevant Function | Input -> Output | Error Handling & Missing Connections / Breakpoints |
|---|---|---|---|---|---|---|---|---|
| 1 | **Customer Product Selection** | Storefront (`frontend`) product card/detail & `referralStoreRoutes` landing | `productRoutes` / `referralStoreRoutes.js` | `GET /api/products`, `GET /api/store/products/:id` | `Product` (`products`) | Route handlers (`referralStoreRoutes.js`) | Product slug/ID -> product JSON (MRP, `discountPrice`, `sizes`, `variants`) | `backend/models/Product.js` lacks `isReferralEnabled` & `referralCommissionPercentage`, causing field mismatch with `admin-services` TS `product.ts`. |
| 2 | **Add to Cart** | Cart UI (`frontend`) | `cartRoutes.js` | `POST /api/cart`, `GET /api/cart` | `Cart` (`carts`) | Cart handlers | `productId`, `qty`, `size`, `color` -> cart item snapshot | Cart price can go stale before checkout; server re-validates prices at checkout (`checkoutRoutes.js` / `payments.controller.js`). |
| 3 | **Checkout** | `frontend/src/components/Cart/Checkout.jsx` | `backend/routes/checkoutRoutes.js` or `payments.controller.js` | `POST /api/checkout`, `POST /api/store/orders` | `Checkout` (`checkouts`) | Checkout POST handler | Cart items, address, `couponCode`, `couponDiscount`, `referral` -> `Checkout` doc (`totalPrice`, `deliveryCharge`, `serviceFee`) | **Shipping Divergence:** `Checkout.jsx` & `payments.controller.js:137` add `itemShipping` per line (ignoring `qty`), whereas `checkoutRoutes.js:112` multiplies `shipping * qty`! `serviceFee` hardcoded as `Math.round(itemsTotal * 0.03)`. |
| 4 | **Coupon / Discount Calculation** | `Checkout.jsx` | `backend/routes/couponRoutes.js` | `POST /api/coupons/apply` | `Coupon` (`coupons`) | `router.post("/apply")` (`:25-100`) | `code`, `subtotal`, `products` -> `discountAmount` | **`createOrder` (`payments.controller.js`) does NOT re-validate coupons or increment `Coupon.usedCount`!** It trusts `couponDiscount` from client body or `checkoutDoc`. `couponDiscount` is later **ignored** in vendor payout! |
| 5 | **Razorpay Order Creation** | `Checkout.jsx` | `backend/controllers/payments.controller.js` | `POST /api/createOrder` | `Checkout` (`checkouts`), Razorpay Orders API | `exports.createOrder` (`:1-200`) | Cart/checkout ID -> `calculatedTotal = productsTotal + serviceFee + shipping - couponDiscount` -> `razorpay.orders.create` | **Missing:** Zero commission, PG fee, or vendor split metadata attached to Razorpay Order (no Razorpay Route `transfers` created at capture time). |
| 6 | **Payment Verification** | `Checkout.jsx` Razorpay handler | `backend/controllers/payments.controller.js` | `POST /api/verifyPayment`, `POST /api/razorpay-webhook`, `POST /api/webhook` | `Checkout`, `Order` (`orders`) | `verifyPayment` (`:738`), `handleRazorpayWebhook` (`:775`), `processPaymentCompletion` | `order_id`, `payment_id`, `signature` -> HMAC SHA256 check -> calls `processPaymentCompletion` | Dual endpoints (`/verifyPayment` + `/webhook`) can race if idempotency check fails; webhook secret falls back to `RAZORPAY_SECRET_KEY` (`:778`). |
| 7 | **Order Creation** | `Checkout.jsx` redirects on success; `checkoutRoutes.js` (`PUT /:id/pay`, `POST /:id/finalize`); `referralStoreRoutes.js` (`/:id/payment-success`) | `payments.controller.js` (`processPaymentCompletion`) | Internal to payment verification / `POST /api/checkout/:id/finalize` / `POST /api/store/orders/:id/payment-success` | `Order` (`orders`), `Product` (`products`), `AdminProductSale` (`adminproductsales`) | `processPaymentCompletion` | Verified payment -> creates `Order`, decrements `Product.countInStock`, inserts `AdminProductSale` (admin products only) | **CRITICAL LOSS:** `payments.controller.js` creates `Order` with `isPaid: true` **without** `platformFeeAmount`, `razorpayFeeAmount`, `vendorNetPayout`, `vendorPayoutStatus`, **and without calling `processReferralPurchase`** (unlike `checkoutRoutes.js` & `referralStoreRoutes.js`)! Also `backend/models/Order.js` doesn't even define those payout fields in its schema! |
| 8 | **Vendor Assignment** | Admin `products/[id]` or `productsTransfer` | `vendorOwnershipResolver.js`, `fulfillmentHelper.js`, `payments.controller.js` | Embedded in Order creation | `Order.vendorFulfillments`, `Product.vendorId`/`vendorUserId` | Ownership & fulfillment helpers | `orderItems` -> groups into `vendorFulfillments[]` (`vendorId`, `status`, `trackingNumber`) | `orderItems[]` does **not** reliably store `vendorId` or `platformCommission` on every item in `Order.js`, forcing downstream joins on live `Product` docs. Multi-vendor `vendorFulfillments` lacks `payoutStatus` / `payoutAmount` per vendor! |
| 9 | **Commission Calculation** | Admin `orders/[id]/page.tsx`, `vendors/page.tsx` | `orderController.ts` (`getOrderById`), `vendorController.ts` (`getVendors`, `settleVendorPayouts`) | `GET /api/admin/orders/:id`, `GET /api/admin/vendors`, `POST /api/admin/vendors/:id/settle` | Computed dynamically (NOT stored!) | `getOrderById`, `getVendors`, `settleVendorPayouts` | Joins `Order` + `Product` (+ `Vendor` in `orderController` only) -> ephemeral numbers | **BREAKPOINT:** Commission is **never calculated or persisted at order time**. Two controllers compute two different percentages and bases (`Product ?? Vendor ?? 10` vs `Product ?? 10`). |
| 10 | **Admin Commission Recording** | `dashboard/page.tsx` | `dashboardController.ts`, `AdminProductSale.js` | `GET /api/admin/dashboard` | `AdminProductSale` (admin-owned only), `ReferralPurchase` | `getDashboardData` | No vendor commission ledger! | **CRITICAL MISSING COMPONENT:** There is **no `CommissionLedger` / `PlatformEarnings` collection**. `dashboardController.ts` guesses profit as `Math.round(totalRevenueVal * 0.1745)` and hardcodes fake commission numbers in `topVendors`! |
| 11 | **Vendor Earnings Calculation** | Admin `vendors/page.tsx`, Storefront `VendorDashboard.jsx`, `VendorOrdersPage.jsx` | `vendorController.ts` (`getVendors`), `orderController.ts` (`getOrders`), `backend/routes/vendorRoutes.js` | `GET /api/admin/vendors`, `GET /api/admin/orders` | Dynamic aggregation on `Order` + `Product` | `getVendors` (`:89-108`), `getOrders` | `Order` items -> vendor earnings | Vendor list in `getOrders` shows gross `price * qty` (`vendorTotal`) with **0% deductions**; `getVendors` deducts `productComm + 2% PG`, excludes shipping, and subtracts scalar `vendor.partialPayoutAmount`. |
| 12 | **Order Delivery** | Admin `orders/[id]`, Vendor Portal `VendorOrdersPage.jsx` | `orderController.ts` (`updateOrderStatus`), `backend/routes/vendorRoutes.js` | `PUT /api/admin/orders/:id`, `PUT /api/vendor/orders/:id/status` | `Order` (`status`, `isDelivered`, `deliveredAt`, `isPaid`) | `updateOrderStatus` | Status -> `"Delivered"` | `orderController.ts` (`updateOrderStatus:1765`) blindly flips `isPaid = true` upon delivery; `backend/routes/vendorRoutes.js` updates `status = "Delivered"` **without** setting `isPaid = true` -> creating a gap where `getVendors` hides unpaid delivered orders while `settleVendorPayouts` pays them! |
| 13 | **Return / Cancellation Window** | Customer/Admin shipment cancel | `bluedart.controller.js` (`cancelShipment`), `orderController.ts` | `POST /api/shipment/:orderId/cancel`, `PUT /api/admin/orders/:id` | `Order` | `cancelShipment`, `updateOrderStatus` | Status -> `"Cancelled"` / `"Refunded"` | **NO RETURN WINDOW / ESCROW HOLD / REVERSAL LOGIC!** A vendor order becomes immediately payable (`pending`) the second `status === "Delivered"`. No settlement hold days (e.g. T+7), no automated Razorpay refund-to-payout reversal, and if a vendor was already paid (`partialPayoutAmount` or `paid`), refunding/cancelling does **not** claw back or offset vendor balance. |
| 14 | **Vendor Settlement** | Admin `vendors/page.tsx` Settlement Modal | `vendorController.ts` (`settleVendorPayouts`) | `POST /api/admin/vendors/:id/settle` | `Vendor`, `Order`, `ReferralPurchase` | `settleVendorPayouts` (`:717-837`) | `isFullPayment` / custom `amount` | Matches `{ status: "Delivered" }` **without `isPaid: true`** on `productPayouts` (while `referralPayouts` requires `isPaid: true`). If `isFullPayment` is true, updates `Order.vendorPayoutStatus = "paid"` **at whole-Order level**, wiping unpaid co-vendors in multi-vendor orders! No settlement history/payout document created! |
| 15 | **Final Payout (Razorpay Route)** | `vendors/page.tsx` | `razorpayService.ts` (`createLinkedAccount`, `transferToLinkedAccount`) | Razorpay `accounts.create` / `transfers.create` | `Vendor.razorpayAccountId` | `transferToLinkedAccount` (`:53-76`) | `accountId`, `amountInRupees` -> `razorpay.transfers.create` (`amount * 100` paise) | **No idempotency key / transfer ID saved in DB!** Transfer executes before DB `updateMany`/`vendor.save()`: if DB save fails or admin double-clicks, real money is transferred twice with zero audit trail. Also transfers are **flat payouts from merchant balance** rather than linked to captured `paymentId` route splits. |

---

## Phase 5 – Commission Formula Verification

Below is the exact verification of every implemented formula and component across the codebase.

### 1. Customer Checkout Formula (`backend/controllers/payments.controller.js:127-162`)
Let $P_i$ be the resolved unit selling price (`discountPrice` if applicable, else `price`) and $q_i$ be quantity of line item $i$:
$$\text{ProductsTotal} = \sum_i (P_i \times q_i)$$
$$\text{ServiceFee} = \text{round}(\text{Checkout.serviceFee} \;\text{??}\; (\text{ProductsTotal} \times 0.03))$$
$$\text{Shipping}_{\text{payments.js}} = \sum_i \text{shippingCharge}_i \quad \text{(per item, NOT } \times q_i\text{!)}$$
$$\text{Shipping}_{\text{checkoutRoutes.js}} = \sum_i (\text{shippingCharge}_i \times q_i)$$
$$\text{TotalPrice (Customer Paid)} = \text{round}\big(\max(\text{ProductsTotal} + \text{ServiceFee} + \text{Shipping} - \text{CouponDiscount}, 0)\big)$$

### 2. Vendor Settlement Formula (`vendorController.ts` — `getVendors:89-108` & `settleVendorPayouts:734-743`)
Implemented verbatim in MongoDB `$sum` / `$subtract` aggregation per line item of vendor's matching orders:
- `gross` $= \text{orderItems.price} \times (\text{orderItems.qty ?? orderItems.quantity ?? } 1)$
- `platComm` $= \text{productDoc.platformCommission ?? } 10$ *(Ignores `Vendor.platformCommission`!)*
- `platformCommissionFee` $= \text{gross} \times \frac{\text{platComm}}{100}$
- `gatewayFee` $= \text{gross} \times 0.02$ *(2% of item gross, NOT customer `totalPrice`; 0% GST on PG fee!)*
- `itemVendorNet` $= \max\big(0, \text{gross} - (\text{platformCommissionFee} + \text{gatewayFee})\big)$
- `VendorPendingPayout` (`getVendors:177`) $= \text{round}\big(\max(0, \sum \text{pendingItemVendorNet} - \text{Vendor.partialPayoutAmount}) \times 100\big) / 100$
- **Excluded completely:** `deliveryCharge`, `serviceFee` (`3%`), `couponDiscount`, `ReferralPurchase` deductions, `Vendor.platformCommission`, and `18%` GST on Razorpay fees.

### 3. Order Detail Breakdown Formula (`orderController.ts` — `getOrderById:1256-1276, 1322-1340, 1599-1602`)
- Per item commission rate: `itemComm` $= \text{product?.platformCommission ?? product?.vendorId?.platformCommission ?? } 10$
- Per item platform fee: `itemPlatformFee` $= \text{round}\big(\frac{\text{itemTotal} \times \text{itemComm}}{100} \times 100\big) / 100$
- **Line-item `vendorPayout` (`:1276`)**: $\text{itemTotal} - \text{itemPlatformFee}$ *(Does NOT deduct 2% PG fee!)*
- Order-level `payoutBreakdown`:
  - `productsTotal` $= \sum \text{itemTotal}$ (fallback `order.totalPrice`)
  - `totalPlatformFeeAmount` $= \sum \text{itemPlatformFee}$
  - `grossTotal` $= \text{order.totalPrice || (productsTotal + deliveryCharge) || productsTotal || } 0$
  - `razorpayFeeAmount` $= \text{round}\big((\text{grossTotal} \times 0.02) \times 100\big) / 100$ *(2% of customer `totalPrice`, NO 18% GST)*
  - `vendorProductPayout` $= \max\big(0, \text{round}((\text{productsTotal} - \text{totalPlatformFeeAmount} - \text{razorpayFeeAmount}) \times 100) / 100\big)$
  - `vendorShippingPayout` $= \text{order.deliveryCharge || } 0$
  - `vendorPayoutAmount` $= \max\big(0, \text{round}((\text{vendorProductPayout} + \text{vendorShippingPayout}) \times 100) / 100\big)$
- **Contradictions with Settlement (`vendorController.ts`):** (a) Includes `Vendor.platformCommission` fallback; (b) charges 2% PG fee on `order.totalPrice` instead of `productsTotal`; (c) **credits 100% of `deliveryCharge` to vendor**, whereas `settleVendorPayouts` pays the vendor **₹0** for shipping!

### 4. Referral Commission Formulas (3 Conflicting Implementations)
1. **Persistence (`backend/utils/referralUtils.js:8-26` `computeCommissionAmount`):** Hardcodes `platformCutPercent = 15`. `vendorProductRevenue = amount * 0.85`. Percentage referral $= \text{round}((0.85 \times \text{amount} \times \text{value} / 100) \times 100)/100$. Fixed referral $= \min(\text{value}, 0.85 \times \text{amount})$.
2. **Order Detail UI (`orderController.ts:748, 1330-1337`):** `referralFee = Math.round(((totalPlatformFeeAmount * refCommVal) / 100) * 100) / 100` — calculates referral as a percentage of **Platform Fee** instead of remaining vendor revenue!
3. **Admin Product Step 7 Preview (`products/new/page.tsx:1849-1855`, `[id]/page.tsx:2042-2048`):** `platformFee = round(sellingPrice * (Number(form.platformCommission) || 10) / 100)`, `referralAmount = round((sellingPrice - platformFee) * refCommRate / 100)`, `finalVendorEarnings = (sellingPrice - platformFee) - referralAmount`.

### 5. Gateway Fee & GST Reality vs. Code
- **Real Indian Razorpay Fee:** Standard `2%` PG fee attracts `18%` GST on the fee itself (`2% * 1.18 = 2.36%` effective deduction on `totalPrice`).
- **Code Implementation:** Deducts `2.00%` only (with zero GST provision) AND applies it inconsistently (`itemGross * 0.02` in settlement vs `order.totalPrice * 0.02` in Order Detail vs `0%` in line items & `getOrders`!).

---

## Phase 6 – 10 Numerical Verification Test Cases

All values in **INR (₹)**. Let **Real Razorpay PG Cost (with 18% GST)** = $\text{round}(\text{CustomerTotal} \times 0.02 \times 1.18, 2)$ for economic reconciliation.

| TC | Scenario Inputs | Customer Pays (`createOrder`) | `vendorController.ts` (Actual Settlement) | `orderController.ts` (`getOrderById` Breakdown) | Divergence (`Settlement - OrderUI`) | Referral Payout (`referralUtils.js`) vs UI Preview | Real Platform Net Cash After Actual Settlement & 2.36% PG |
|---|---|---:|---:|---:|---:|---:|---|
| **TC-01** | Standard single item: Selling ₹1,000, qty 1, Ship ₹50, Coupon ₹0, Prod comm `10%` (Vendor `10%`), No referral | `1000 + 30 (3%) + 50 =` **₹1,080** | Gross 1000 − 100 (10%) − 20 (2% PG) + 0 ship = **₹880.00** | Prod 1000 − 100 (10%) − 21.60 (2% of 1080) + 50 ship = **₹928.40** *(line item: ₹900)* | **-₹48.40** | N/A | Collects ₹1,080 − ₹25.49 PG(incl. GST) − ₹880 = **₹174.51** *(keeps ₹50 shipping + ₹30 fee + ₹100 comm − ₹5.49 GST/PG shortfall)* |
| **TC-02** | Vendor custom rate NOT on product: Selling ₹2,000, qty 1, Ship ₹0, Vendor comm `18%`, Prod comm `undefined` | `2000 + 60 =` **₹2,060** | `product.platformCommission` missing -> **uses 10%** (`₹200`) − ₹40 PG = **₹1,760.00** | Uses `Vendor 18%` (`₹360`) − 41.20 (2% of 2060) = **₹1,598.80** | **+₹161.20 OVERPAID** | N/A | Collects ₹2,060 − ₹48.62 PG − ₹1,760 = **₹251.38** *(intended 18% comm alone was ₹360; loses ₹160 to vendor)* |
| **TC-03** | Product override + Discount Price + Multi-qty shipping: MRP ₹1,500, Discount ₹1,200, qty 2, Ship ₹80, Prod `15%`, Vendor `10%` | `createOrder`: `2400 + 72 + 80 =` **₹2,552** *(checkoutRoutes: **₹2,632** w/ ₹160 ship)* | Uses ₹2,400 − 360 (15%) − 48 (2%) = **₹1,992.00** | Uses ₹2,400 − 360 (15%) − 51.04 (2% of 2552) + 80 ship = **₹2,068.96** | **-₹76.96** *(+₹80 shipping bug at checkout)* | N/A | Collects ₹2,552 − ₹60.23 PG − ₹1,992 = **₹499.77** |
| **TC-04** | Heavy Coupon Order: Selling ₹1,000, qty 1, Ship ₹0, Coupon `FLAT500` (`₹500` off), Prod `10%` | `1000 + 30 - 500 =` **₹530** | Ignores coupon: `1000 - 100 - 20 =` **₹880.00** | `1000 - 100 - 10.60 (2% of 530) =` **₹889.40** | **-₹9.40** | N/A | Collects **₹530** − ₹12.51 PG − **₹880** = **-₹362.51 LOSS** |
| **TC-05** | 100% Coupon Order: Selling ₹1,000, qty 1, Ship ₹0, Coupon ₹1,000 off, Prod `10%` | `max(1000 + 30 - 1000, 0) =` **₹30** *(serviceFee still billed!)* | `1000 - 100 - 20 =` **₹880.00** | `1000 - 100 - 0.60 (2% of 30) =` **₹899.40** | **-₹19.40** | N/A | Collects **₹30** − ₹0.71 PG − **₹880** = **-₹850.71 LOSS** |
| **TC-06** | Multi-Vendor Order: Vendor A (₹1,000 @ `10%`) + Vendor B (₹2,000 @ `15%`), Ship ₹100 total, Coupon ₹0 | `3000 + 90 + 100 =` **₹3,190** | Vendor A: `1000 - 100 - 20 = ₹880`<br>Vendor B: `2000 - 300 - 40 = ₹1,660`<br>**BUG:** Paying Vendor A in full sets Order `vendorPayoutStatus = "paid"`, zeroing Vendor B's ₹1,660 pending! | Combined single `payoutBreakdown`: `3000 - 400 - 63.80 + 100 =` **₹2,636.20** (no vendor split!) | **-₹96.20** combined + **₹1,660 corruption** | N/A | If both paid manually: ₹3,190 − ₹75.28 PG − ₹2,540 = **₹574.72** |
| **TC-07** | Zero Platform Commission (`Product.platformCommission = 0`, Vendor `12%`): Selling ₹1,000, qty 1, Ship ₹0 | `1000 + 30 =` **₹1,030** | `0 ?? 10` = `0%` -> `1000 - 0 - 20 =` **₹980.00** *(Note: UI Step 7 displays `10%` due to `\|\| 10`; saving blank overwrites `0` with `10`!)* | `0 ?? 12 ?? 10` = `0%` -> `1000 - 0 - 20.60 =` **₹979.40** | **+₹0.60** | N/A | Collects ₹1,030 − ₹24.31 PG − ₹980 = **₹25.69** (from ₹30 serviceFee) |
| **TC-08** | Referral-Enabled Product: Selling ₹1,000, qty 1, Ship ₹0, Prod comm `10%`, Referral `5%` | `1000 + 30 =` **₹1,030** | Vendor settles **₹880.00** (`referral` NOT subtracted from vendor!); Referrer settles **₹42.50** (if paid via `referralPayouts`) | `payoutBreakdown`: **₹879.40** to vendor; `referralFee = 5% of ₹100 platFee =` **₹5.00** | **+₹0.60** vendor / **₹37.50** referral | `referralUtils.js`: `5% * (1000 * 0.85) =` **₹42.50**<br>Step 7 UI preview: `5% * 900 =` **₹45** (vendor preview `₹855`) | Platform keeps: ₹1,030 − ₹24.31 PG − ₹880 vendor − ₹42.50 referrer = **₹83.19** *(platform bears 100% of referral payout instead of vendor!)* |
| **TC-09** | Unpaid Delivered Order (`status: "Delivered"`, `isPaid: false`, e.g., vendor marks delivered via legacy route): Selling ₹1,000, Prod `10%`, Ship ₹0 | ₹0 paid (or external) | `getVendors` (filters `isPaid: true`): **₹0.00 pending**<br>`settleVendorPayouts` (omits `isPaid: true` on `productPayouts`): **pays ₹880.00**! | `payoutBreakdown` displays **₹900.00** (or w/ 2% if paid total) | **₹880.00 unbacked payout** | N/A | **₹880.00 paid out with ₹0 collected** if triggered before `isPaid: true` |
| **TC-10** | Partial Payout + Rounding: 2 Delivered orders @ ₹999 each, Prod `12%`, Ship ₹0; Admin previously paid partial ₹500 | `999 + 30 = ₹1,029` × 2 = **₹2,058** | Per order: `999 - 119.88 - 19.98 = ₹859.14`. Two orders = `₹1,718.28`.<br>Minus `vendor.partialPayoutAmount (500)` = **₹1,218.28** due | Per order `payoutBreakdown`: `999 - 119.88 - 20.58 = ₹858.54` (×2 = **₹1,717.08**) | **+₹1.20** gross + scalar `partialPayoutAmount` not tied to orders | N/A | Collects ₹2,058 − ₹48.57 PG − ₹1,718.28 = **₹291.15** |

---

## Phase 7 – Admin Dashboard vs. Backend API Reconciliation

| UI Screen (`admin/mwellnessbazaar-admin`) | Backend API & Controller (`admin-services`) | Discrepancies & Reconciliation Findings |
|---|---|---|
| **Dashboard (`app/dashboard/page.tsx`)** | `GET /api/admin/dashboard` -> `dashboardController.ts` | 1. **Total Revenue:** Sums `Order.totalPrice` (`isPaid: true`), which includes customer `deliveryCharge` and `serviceFee`, minus `couponDiscount` — this is **GMV collected**, not net revenue.<br>2. **Total Profit:** Computed via **hardcoded heuristic** `Math.round(totalRevenueVal * 0.1745) \|\| 684320` — **NOT actual commission minus payouts/fees!**<br>3. **Top Vendors Table (`dashboardController.ts:275-290`):** Uses **completely fabricated placeholder math** even when live vendors exist (`rev: 482000 - idx*70000`, `orders: 1245 - idx*140`, `comm: 48200 - idx*7000`), giving every top vendor a fake 10% commission.<br>4. **Top Products & Donut & Line Charts:** `topProducts` fabricates units sold and revenue (`1254 - idx*180`, `182000 - idx*25000`), and `dashboardCache` caches for 5 minutes across mutations. |
| **Partner Management (`app/vendors/page.tsx`)** | `GET /api/admin/vendors`, `POST /api/admin/vendors/:id/settle`, `PUT /api/admin/vendors/:id` -> `vendorController.ts` | 1. Pending/Upcoming/Settled payout uses `productDoc.platformCommission ?? 10` (`Vendor.platformCommission` ignored!).<br>2. When admin edits vendor commission in Vendor Modal, pending payouts in the UI do **not** reflect the new rate unless products are individually updated.<br>3. Partial payout tracking uses scalar `Vendor.partialPayoutAmount` across all pending orders; full settlement marks entire multi-vendor `Order`s as `"paid"`.<br>4. `sendVendorMail` lets admin send an MOU PDF/DOCX stating any commission % without updating `Vendor.platformCommission` in MongoDB. |
| **Orders List (`app/orders/page.tsx`)** | `GET /api/admin/orders` -> `orderController.ts` (`getOrders`) | For vendor-role login, `vendorTotal` computes raw `orderItems.price * qty` (`gross`) with **no commission or Razorpay fee deduction**, disagreeing with both `vendors/page.tsx` and `orders/[id]/page.tsx`. |
| **Order Detail (`app/orders/[id]/page.tsx`)** | `GET /api/admin/orders/:id` -> `orderController.ts` (`getOrderById`) | 1. Shows `payoutBreakdown` with `Product ?? Vendor ?? 10`% commission, 2% of `totalPrice`, **AND adds `deliveryCharge`** to vendor payout (`vendorShippingPayout`).<br>2. Simultaneously returns per-item `vendorPayout = total - itemPlatformFee` (without 2% PG deduction).<br>3. Reconciles differently from `vendors/page.tsx` Settlement on almost every order (especially whenever `deliveryCharge > 0`, `serviceFee > 0`, or `Vendor.platformCommission != 10`). |
| **Product Referrals (`app/product-referrals/page.tsx`)** | `GET /api/admin/referral-purchases`, `GET /api/admin/referral-assignments` -> `referralController.ts` | `getReferralPurchases` computes `platformChargeAmount` using `prod.platformCommission ?? 15` minus `p.commissionAmount` (computed by `referralUtils.js` with hardcoded `15%`), contradicting `orderController.ts` (`refCommVal% of totalPlatformFeeAmount`) and `products/[id]` Step 7 preview (`refCommRate% of (price - platformFee)`). |
| **Product Create / Edit (`products/new`, `products/[id]`)** | `POST /api/admin/products`, `PUT /api/admin/products/:id` -> `productController.ts` | UI omits any input control for `platformCommission` yet submits `10` if blank (`new:781`, `[id]:942`). Step 7 Live Breakdown ignores 2% PG fee and treats `0%` commission as `10%` (`\|\| 10`). |

---

## Phase 8 – Database & API Read-Only Verification Pack

Because live DB credentials were not invoked in this read-only workspace audit, run these exact read-only queries against MongoDB and REST endpoints to populate Phase 2 & 3 live tables and quantify historical financial drift.

### 1. Read-Only MongoDB Queries

**Query A — Product-Wise Commission & Conflict Audit (Phase 3):**
```javascript
db.products.aggregate([
  {
    $lookup: {
      from: "vendors",
      localField: "vendorId",
      foreignField: "_id",
      as: "vendor"
    }
  },
  { $unwind: { path: "$vendor", preserveNullAndEmptyArrays: true } },
  {
    $project: {
      productName: "$name",
      sku: 1,
      sellingPrice: { $ifNull: ["$discountPrice", "$price"] },
      mrp: "$price",
      productCommission: "$platformCommission",
      vendorName: { $ifNull: ["$vendor.businessName", "$vendor.vendorName"] },
      vendorCommission: "$vendor.platformCommission",
      settlementEffectiveComm: { $ifNull: ["$platformCommission", 10] },
      orderDetailEffectiveComm: {
        $ifNull: ["$platformCommission", { $ifNull: ["$vendor.platformCommission", 10] }]
      },
      hasSettlementMismatch: {
        $ne: [
          { $ifNull: ["$platformCommission", 10] },
          { $ifNull: ["$platformCommission", { $ifNull: ["$vendor.platformCommission", 10] }] }
        ]
      }
    }
  }
]);
```

**Query B — Order Settlement Integrity & Coupon/Multi-Vendor Drift Audit:**
```javascript
db.orders.aggregate([
  { $match: { status: { $in: ["Delivered", "Processing", "Shipped"] } } },
  {
    $project: {
      orderNumber: 1,
      status: 1,
      isPaid: 1,
      vendorPayoutStatus: 1,
      totalPrice: 1,
      deliveryCharge: { $ifNull: ["$deliveryCharge", 0] },
      serviceFee: { $ifNull: ["$serviceFee", 0] },
      couponCode: 1,
      couponDiscount: { $ifNull: ["$couponDiscount", 0] },
      fulfillmentCount: { $size: { $ifNull: ["$vendorFulfillments", []] } },
      itemsGross: {
        $sum: {
          $map: {
            input: "$orderItems",
            as: "i",
            in: { $multiply: [{ $ifNull: ["$$i.price", 0] }, { $ifNull: ["$$i.qty", { $ifNull: ["$$i.quantity", 1] }] }] }
          }
        }
      }
    }
  },
  {
    $match: {
      $or: [
        { fulfillmentCount: { $gt: 1 } },                          // Multi-vendor order risk
        { couponDiscount: { $gt: 0 } },                            // Coupon pre-discount commission risk
        { $and: [{ status: "Delivered" }, { isPaid: false }] },    // Unpaid delivered payout leak
        { vendorPayoutStatus: null }                               // Orders created by JS backend lacking TS schema default
      ]
    }
  }
]);
```

**Query C — Cross-Backend Referral & Assignment Drift:**
```javascript
// Duplicate or mismatched indexes/records across backend (JS) & admin-services (TS)
db.referralpurchases.aggregate([
  { $group: { _id: "$orderId", count: { $sum: 1 }, products: { $push: "$productId" }, totalRefComm: { $sum: "$commissionAmount" } } },
  { $match: { count: { $gt: 1 } } }
]);

// Orphaned orders missing referral purchases despite order.referral metadata
db.orders.find(
  { isPaid: true, "referral.code": { $exists: true, $ne: "" } },
  { orderNumber: 1, totalPrice: 1, referral: 1 }
);
```

### 2. Read-Only Admin REST API Endpoints (Require Admin Bearer Token)
- `GET /api/admin/vendors` (`admin-services`) — live vendor list, `platformCommission`, `pendingPayout`, `upcomingPayout`, `settledPayout`, `partialPayoutAmount`.
- `GET /api/admin/products?limit=500` (`admin-services`) — product catalog with `platformCommission`, `vendorId`, `isReferralEnabled`, `referralCommissionPercentage`.
- `GET /api/admin/orders?limit=50` & `GET /api/admin/orders/:id` (`admin-services`) — `payoutBreakdown`, `vendorPayout`, `razorpayFeeAmount`.
- `GET /api/admin/dashboard` (`admin-services`) — verify simulated vs live counts.
- `GET /api/admin/referral-purchases` (`admin-services` / `backend`) — recorded referral payouts.

---

## Phase 9 – Consolidated Bug / Breakpoint Summary Table & Flow Diagram

### End-to-End Order-to-Payout Flowchart (`mermaid`)

```mermaid
flowchart TD
    A["Customer Cart & Checkout<br/>Checkout.jsx"] --> B["Coupon Validation<br/>POST /api/coupons/apply"]
    A --> C["Razorpay Order Creation<br/>payments.controller.js: createOrder<br/>(+3% serviceFee, +shipping per item, -couponDiscount)"]
    C --> D["Payment Verification / Webhook<br/>verifyPayment / handleRazorpayWebhook"]
    D --> E["Order Created in MongoDB<br/>NO commission/PG/payout snapshot!<br/>NO processReferralPurchase!<br/>NO Coupon.usedCount increment!"]
    E --> F{"Two Divergent Settlement / Display Consumers"}
    F --> G["Admin Order Detail<br/>orderController.ts: getOrderById<br/>Rate: Product ?? Vendor ?? 10%<br/>PG: 2% of totalPrice<br/>Adds deliveryCharge to vendor<br/>Referral: % of platformFee"]
    F --> H["Vendor Summary & Settlement<br/>vendorController.ts: getVendors & settleVendorPayouts<br/>Rate: Product ?? 10% (IGNORES Vendor!)<br/>PG: 2% of itemGross<br/>Shipping = 0 to vendor<br/>Ignores couponDiscount & referral"]
    E --> I["Referral Engine<br/>referralUtils.js: computeCommissionAmount<br/>Hardcodes 15% platform cut!<br/>Writes ReferralPurchase"]
    H --> J["Delivery Marking<br/>admin-services sets isPaid=true<br/>backend vendorRoutes leaves isPaid unchanged!"]
    J --> K["Razorpay Route Payout<br/>settleVendorPayouts + razorpayService.ts<br/>NO isPaid filter on productPayouts!<br/>NO idempotency key; transfers before DB save!<br/>Full pay marks whole multi-vendor Order paid!"]
    K --> L["Gaps: No Escrow Window,<br/>No Commission/Payout Ledger,<br/>No Refund Clawback"]
```

### Bug & Breakpoint Registry

| ID | Severity | Component / File | Function / Lines | Defect Description | Financial / Operational Impact |
|---|---|---|---|---|---|
| **B-01** | **CRITICAL** | `admin-services/src/controllers/vendorController.ts` | `getVendors` (`:101`), `settleVendorPayouts` (`:740`) | Uses `productDoc.platformCommission ?? 10`; **never reads `vendor.platformCommission`**. | Custom vendor-level commission rates (e.g., 15%–25%) silently drop to **10%** during payout calculation & actual Razorpay Route settlement (`orderController` shows vendor %, settlement pays 10%). |
| **B-02** | **CRITICAL** | `admin-services/src/controllers/vendorController.ts` | `settleVendorPayouts` (`:827-836`) | On full payment, updates `Order.vendorPayoutStatus = "paid"` via `Order.updateMany` at the **Order** root level instead of per-vendor inside `vendorFulfillments`. | In any multi-vendor order, paying Vendor A **marks Vendor B's unpaid items as `"paid"`**, erasing Vendor B's owed payout from the admin queue. |
| **B-03** | **CRITICAL** | `vendorController.ts` & `orderController.ts` | `getVendors` / `settleVendorPayouts` vs `getOrderById` (`:1322-1340`) | Pre-coupon `price * qty` used as commission & payout base while customer `totalPrice` subtracts `couponDiscount`. | Platform pays out commission-adjusted **full price** to vendors even when coupon absorbed 50%–100% of customer cash -> direct negative margin / cash loss. |
| **B-04** | **CRITICAL** | `backend/controllers/payments.controller.js` | `processPaymentCompletion` | Razorpay order verification creates `Order`, decrements stock, writes `AdminProductSale`, **never computes/snapshots commission, PG fee, or vendor payout, never increments `Coupon.usedCount`, and never calls `processReferralPurchase`**. | Primary checkout path leaves `ReferralPurchase` unrecorded and leaves commission un-snapshotted; future commission edits retroactively rewrite historical order payouts. |
| **B-05** | **CRITICAL** | `admin-services/src/controllers/vendorController.ts` & `razorpayService.ts` | `settleVendorPayouts` (`:717-837`), `transferToLinkedAccount` (`:53-76`) | No `Payout`/`Settlement` ledger model; no idempotency key on `razorpay.transfers.create`; transfer runs **before** DB state mutation (`updateMany` / `vendor.save`); `productPayouts` lacks `isPaid: true` filter. | Duplicate click or DB failure after transfer causes double real-money bank payout with zero transfer ledger; unpaid `"Delivered"` orders can be settled. |
| **B-06** | **HIGH** | `vendorController.ts` vs `orderController.ts` | `getVendors` / `settleVendorPayouts` vs `getOrderById` (`:1325-1340`, `:1599-1602`) | Contradictory shipping & PG fee formulas: `getOrderById` adds `deliveryCharge` to vendor payout and computes 2% PG fee on customer `totalPrice`; `vendorController.ts` gives **₹0** shipping and computes 2% PG fee on item `gross`. | `Orders/[id]` breakdown and `Vendors Settlement` disagree on **every single order** that has shipping charges or 3% `serviceFee`. |
| **B-07** | **HIGH** | `admin/mwellnessbazaar-admin/app/products/new/page.tsx` & `[id]/page.tsx` | UI forms + `:781`, `:942`, `:1850`, `:2043` | Neither product form renders a `platformCommission` input field; submit hardcodes `: 10` if blank; Step 7 preview uses `Number(...) \|\| 10` (turning `0%` into `10%`). | Admins cannot configure product-specific commission in Product UI, and editing an existing product with blank `platformCommission` overwrites it to `10%`. |
| **B-08** | **HIGH** | `backend/utils/referralUtils.js` vs `orderController.ts` vs `referralController.ts` vs UI Step 7 | `computeCommissionAmount` (`:8-26`) vs `getOrderById` (`:748, :1332`) vs `getReferralPurchases` (`:572-575`) | Hardcodes `platformCutPercent = 15` in `referralUtils.js`; `orderController` uses `% of totalPlatformFeeAmount`; `products/[id]` Step 7 uses `% of (price - platformFee)` and deducts from vendor net, while `settleVendorPayouts` pays vendor full net without subtracting referral! | Referrer commission, platform net, and vendor net fail to reconcile across every screen; platform effectively absorbs referral payouts out of its own commission. |
| **B-09** | **HIGH** | `payments.controller.js` (`:137`) vs `checkoutRoutes.js` (`:112`) vs `Checkout.jsx` (`:242`) | `createOrder` vs checkout finalize | `payments.controller.js` & `Checkout.jsx` add `shippingCharge` once per item; `checkoutRoutes.js` multiplies `shippingCharge * qty`. `payments.controller.js` doesn't validate coupons server-side. | Different checkout paths charge customers different shipping fees; unvalidated `couponDiscount` payload risk if not strictly derived from `Checkout` doc. |
| **B-10** | **HIGH** | `vendorController.ts` & `orderController.ts` | `settleVendorPayouts`, `getOrderById`, `cancelShipment` | **No 18% GST on Razorpay 2% PG fee** (`2.36%` real vs `2.00%` modeled), and **zero refund/return hold window or settlement clawback** after delivery. | Platform under-recovers 0.36% PG GST on every order and has no mechanism to deduct/recover funds if a delivered & settled order is returned/refunded. |
| **B-11** | **MEDIUM** | `admin-services/src/controllers/dashboardController.ts` | `getDashboardData` (`:258-290` & profit calc) | Profit calculated as hardcoded `0.1745` of GMV (or fallback `684320`); `topVendors` revenue/orders/commission (`482000 - idx*70000`) and `topProducts` units/rev are hardcoded mock math. | Admin financial dashboard misleads executives with synthetic profit and fake vendor commission leaderboards. |
| **B-12** | **MEDIUM** | `backend/models/*` vs `admin-services/src/models/*` | `Order.js` vs `order.ts`; `Vendor.js` vs `vendor.ts`; `Product.js` vs `product.ts`; `ReferralPurchase.js` vs `referralPurchase.ts`; `ReferralAssignment.js` vs `vendorProductAssignment.ts` | Cross-service schema drift: `Order.js` lacks `vendorPayoutStatus`, `platformFeeAmount`, `razorpayFeeAmount`, `vendorNetPayout`; `Vendor.js` lacks `partialPayoutAmount`, `razorpayAccountId`, `"disabled"`; `ReferralPurchase.js` uses `{orderId, productId}` unique index while `referralPurchase.ts` puts `unique` on `orderId` alone! | Orders created by `backend` omit payout fields unless `admin-services` TS schema queries supply defaults; multi-product referral purchases fail unique key insert if written via `admin-services` Mongoose model. |
| **B-13** | **MEDIUM** | `admin-services/src/controllers/vendorController.ts` & `backend/routes/vendorRoutes.js` | `sendVendorMail` (`:538-577`), vendor order status endpoint | `sendVendorMail` generates MOU DOCX with admin-entered `platformCommission` without saving to `Vendor`; vendor order delivery update in `backend/routes/vendorRoutes.js` omits `isPaid = true` (unlike `orderController.ts:1765`). | Legal vendor agreement can state a different % than DB; orders marked delivered by vendors disappear from `getVendors` pending queue while still matched by `settleVendorPayouts`. |

---

## Phase 10 – Verification Summary & Non-Invasive Remediation Roadmap

> **Note:** No source files, database records, or credentials were modified during this audit. All recommendations below are architectural proposals for engineering review.

1. **Snapshot Financial Ledger Fields at Order Creation:** Persist immutable per-item and per-fulfillment snapshots (`commissionPercent`, `commissionSource`, `platformFeeAmount`, `couponShare`, `shippingFee`, `gatewayFeeWithGst`, `referralFeeAmount`, `vendorNetPayout`, `payoutStatus`) inside `Order.vendorFulfillments[]` in `payments.controller.js` (`processPaymentCompletion`) and unify schemas between `backend/` and `admin-services/`.
2. **Introduce an Immutable `SettlementPayout` Collection & Idempotency:** Replace scalar `Vendor.partialPayoutAmount` and Order-root `vendorPayoutStatus` with a dedicated ledger linked to `(orderId, vendorId, razorpayTransferId)` using Razorpay idempotency headers, updating ledger state atomically before/around transfers.
3. **Unify Commission Priority & Surface Product Commission in Admin UI:** Enforce `Product.platformCommission ?? Vendor.platformCommission ?? 10` identically across `vendorController.ts`, `orderController.ts`, and `productController.ts`, and add a validated `0–100` `platformCommission` field to `products/new` and `products/[id]` without overwriting `0` or vendor rates with `10`.
4. **Decide & Enforce Coupon, Shipping, Referral, and PG-GST Policy:**
   - Explicitly model who funds coupons (platform vs vendor) and align commission/payout base accordingly.
   - Align `createOrder` vs `checkoutRoutes` shipping and `vendorController` vs `orderController` vendor shipping credit.
   - Replace `referralUtils.js`'s hardcoded `15%` cut and `orderController.ts`'s `platformFee` basis with one canonical referral formula, and deduct PG fee at `2.36%` (`2% + 18% GST`).
5. **Add Escrow / Return Window & Replace Fake Dashboard Metrics:** Hold vendor settlements until `deliveredAt + ReturnWindowDays` (with cancellation/refund reversal entries), validate coupons & increment `usedCount` inside `payments.controller.js`, and replace `dashboardController.ts`'s `0.1745` heuristic and synthetic `topVendors`/`topProducts` arrays with real aggregations.
