import { lazy, Suspense, useEffect, useRef } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Provider } from "react-redux";
import { Toaster } from "sonner";
import store from "./redux/store";

import UserLayout from "./components/Layout/UserLayout";
import Collection from "./pages/CollectionPage";
import VendorReferralStorePage from "./pages/VendorReferralStorePage";
import ProtectedRoutes from "./components/common/ProtectedRoutes";
import SessionExpiredModal from "./components/common/SessionExpiredModal";
import { readReferralParams, saveReferralContext } from "./services/referralStorage";
import { trackMetaEvent } from "./lib/meta-pixel";
import { trackGtmPageView } from "./lib/gtm";

// Lazy-loaded route components for optimal initial bundle performance
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const Profile = lazy(() => import("./pages/Profile"));
const ProductDetails = lazy(() => import("./components/Products/ProductDetails"));
const Checkout = lazy(() => import("./components/Cart/Checkout"));
const OrderConfirmationPage = lazy(() => import("./pages/OrderConfirmationPage"));
const OrderDetailsPage = lazy(() => import("./pages/OrderDetailsPage"));
const MyOrdersPage = lazy(() => import("./pages/MyOrdersPage"));
const MyAddressesPage = lazy(() => import("./pages/MyAddressesPage"));
const WishlistPage = lazy(() => import("./pages/WishlistPage"));
const SupportPage = lazy(() => import("./pages/SupportPage"));
const AboutUs = lazy(() => import("./pages/AboutUs"));
const ContactUs = lazy(() => import("./pages/ContactUs"));
const PrivacyPolicy = lazy(() => import("./pages/privacyPolicy"));
const RefundPolicy = lazy(() => import("./pages/refundPolicy"));
const ShippingPolicy = lazy(() => import("./pages/ShippingPolicy"));
const TermsConditions = lazy(() => import("./pages/TermsConditions"));
const PricingPolicy = lazy(() => import("./pages/PricingPolicy"));

const BlogList = lazy(() => import("./components/Blog/BlogList"));
const BlogDetail = lazy(() => import("./components/Blog/BlogDetail"));
const RoutineBuilderPage = lazy(() => import("./pages/RoutineBuilderPage"));

const VendorLogin = lazy(() => import("./pages/VendorLogin"));
const VendorRegister = lazy(() => import("./pages/VendorRegister"));
const VendorDashboard = lazy(() => import("./pages/VendorDashboard"));
const VendorOrdersPage = lazy(() => import("./pages/VendorOrdersPage"));
const VendorManageProducts = lazy(() => import("./pages/VendorManageProducts"));
const ProductRequestForm = lazy(() => import("./components/Vendor/ProductRequestForm"));
const ProductRequestsList = lazy(() => import("./components/Vendor/ProductRequestsList"));
const VendorProfile = lazy(() => import("./pages/VendorProfile"));

const AdminLayout = lazy(() => import("./components/Admin/AdminLayout"));
const AdminHomePage = lazy(() => import("./pages/AdminHomePage"));
const UserManagement = lazy(() => import("./components/Admin/UserManagement"));
const ProductManagement = lazy(() => import("./components/Admin/ProductManagement"));
const EditProductPage = lazy(() => import("./components/Admin/EditProductPage"));
const OrderManagement = lazy(() => import("./components/Admin/OrderManagement"));
const NewProductPage = lazy(() => import("./components/Admin/NewProductPage"));
const BlogEditor = lazy(() => import("./components/Admin/BlogEditor"));
const BlogDashboard = lazy(() => import("./components/Admin/BlogDashboard"));
const VendorApprovals = lazy(() => import("./components/Admin/VendorApprovals"));
const ProductRequestsAdmin = lazy(() => import("./components/Admin/ProductRequestsAdmin"));
const ReferralAssignments = lazy(() => import("./components/Admin/ReferralAssignments"));
const ReviewManagement = lazy(() => import("./components/Admin/ReviewManagement"));
const TicketManagement = lazy(() => import("./components/Admin/TicketManagement"));

// Skeleton fallback for lazy-loaded routes
const PageLoader = () => (
  <div className="min-h-[60vh] w-full max-w-7xl mx-auto px-4 py-6 space-y-8 animate-pulse" aria-busy="true" aria-label="Loading page">
    <div className="h-44 sm:h-56 w-full rounded-2xl bg-herb-secondary/70 border border-herb-border" />
    <div className="space-y-3">
      <div className="h-6 w-48 rounded bg-herb-secondary/80" />
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="rounded-xl border border-herb-border bg-herb-card overflow-hidden">
            <div className="aspect-square w-full bg-herb-secondary/60" />
            <div className="p-3 space-y-2">
              <div className="h-3.5 w-4/5 rounded bg-herb-secondary/80" />
              <div className="h-3.5 w-1/2 rounded bg-herb-secondary/60" />
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

const GlobalReferralTracker = () => {
  const location = useLocation();
  useEffect(() => {
    const params = readReferralParams(location.search);
    if (params) {
      saveReferralContext(params);
    }
  }, [location]);
  return null;
};

const MetaPixelPageViewTracker = () => {
  const location = useLocation();
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    trackMetaEvent("PageView");
  }, [location.pathname, location.search]);

  return null;
};

const GtmPageViewTracker = () => {
  const location = useLocation();

  useEffect(() => {
    trackGtmPageView({
      page_path: location.pathname + location.search,
      page_location: typeof window !== "undefined" ? window.location.href : "",
      page_title: typeof document !== "undefined" ? document.title : "",
    });
  }, [location.pathname, location.search]);

  return null;
};

const HomeOrVendorStore = () => {
  const location = useLocation();
  const vendorId = new URLSearchParams(location.search).get("vendorId");
  return vendorId ? <VendorReferralStorePage /> : <Collection />;
};

const App = () => {
  return (
    <Provider store={store}>
      <SessionExpiredModal />
      <BrowserRouter>
        <GlobalReferralTracker />
        <MetaPixelPageViewTracker />
        <GtmPageViewTracker />
        <Toaster position="top-right" />
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<UserLayout />}>
              <Route index element={<HomeOrVendorStore />} />
              <Route path="vendor-store/:vendorId" element={<VendorReferralStorePage />} />
              <Route path="login" element={<Login />} />
              <Route path="register" element={<Register />} />
              <Route path="vendor-login" element={<VendorLogin />} />
              <Route path="vendor-register" element={<VendorRegister />} />
              <Route path="vendor-dashboard" element={<VendorDashboard />} />
              <Route path="vendor/orders" element={<VendorOrdersPage />} />
              <Route path="vendor/manage-products" element={<VendorManageProducts />} />
              <Route path="vendor/product-request/new" element={<ProductRequestForm />} />
              <Route path="vendor/product-request/:requestId" element={<ProductRequestForm />} />
              <Route path="vendor/product-requests" element={<ProductRequestsList />} />
              <Route path="vendor/profile" element={<VendorProfile />} />
              <Route path="profile" element={<Profile />} />
              <Route path="collections/:collection" element={<Collection />} />
              <Route path="category/:categorySlug" element={<Collection />} />
              <Route path="product/:id" element={<ProductDetails />} />
              <Route path="checkout" element={<Checkout />} />
              <Route path="about" element={<AboutUs />} />
              <Route path="contact" element={<ContactUs />} />
              <Route path="privacy-policy" element={<PrivacyPolicy />} />
              <Route path="refund-policy" element={<RefundPolicy />} />
              <Route path="shipping-policy" element={<ShippingPolicy />} />
              <Route path="terms" element={<TermsConditions />} />
              <Route path="pricing-policy" element={<PricingPolicy />} />

              {/* Legacy URL Redirects for Backward Compatibility */}
              <Route path="aboutUs" element={<Navigate to="/about" replace />} />
              <Route path="contactUs" element={<Navigate to="/contact" replace />} />
              <Route path="privacyPolicy" element={<Navigate to="/privacy-policy" replace />} />
              <Route path="refundPolicy" element={<Navigate to="/refund-policy" replace />} />
              <Route path="shippingPolicy" element={<Navigate to="/shipping-policy" replace />} />
              <Route path="termsConditions" element={<Navigate to="/terms" replace />} />
              <Route path="pricingPolicy" element={<Navigate to="/pricing-policy" replace />} />

              <Route
                path="order-confirmation"
                element={<OrderConfirmationPage />}
              />
              <Route path="order/:id" element={<OrderDetailsPage />} />
              <Route path="my-orders" element={<MyOrdersPage />} />
              <Route path="my-addresses" element={<MyAddressesPage />} />
              <Route path="wishlist" element={<WishlistPage />} />
              <Route path="support" element={<SupportPage />} />
              <Route path="help-support" element={<Navigate to="/support" replace />} />

              <Route path="blog" element={<BlogList />} />
              <Route path="blog/:slug" element={<BlogDetail />} />
              <Route path="routine-builder" element={<RoutineBuilderPage />} />

            </Route>
            <Route
              path="/admin"
              element={
                <ProtectedRoutes role="admin">
                  <AdminLayout />
                </ProtectedRoutes>
              }
            >
              <Route index element={<AdminHomePage />} />
              <Route path="users" element={<UserManagement />} />

              <Route path="products" element={<ProductManagement />} />
              <Route path="products/new" element={<NewProductPage />} />
              <Route path="products/:id/edit" element={<EditProductPage />} />
              <Route path="vendor-approvals" element={<VendorApprovals />} />
              <Route path="product-requests" element={<ProductRequestsAdmin />} />
              <Route path="referrals" element={<ReferralAssignments />} />
              <Route path="orders" element={<OrderManagement />} />
              <Route path="blogs" element={<BlogDashboard />} />
              <Route path="blogs/create" element={<BlogEditor />} />
              <Route path="blogs/:id" element={<BlogEditor />} />
              <Route path="reviews" element={<ReviewManagement />} />
              <Route path="tickets" element={<TicketManagement />} />

            </Route>

          </Routes>
        </Suspense>
      </BrowserRouter>
    </Provider>
  );
};

export default App;

