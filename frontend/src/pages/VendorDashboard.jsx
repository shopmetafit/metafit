import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { vendorApiService } from "../services/vendorApi";
import VendorPayoutPanel from "../components/VendorPayoutPanel";

const VendorDashboard = () => {
  const [vendorInfo, setVendorInfo] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [referralData, setReferralData] = useState({
    summary: { totalSales: 0, totalCommission: 0, totalOrders: 0 },
    activeLinks: 0,
    recentSales: [],
  });
  const navigate = useNavigate();

  useEffect(() => {
    // Check if vendor is logged in and approved
    const vendorToken = localStorage.getItem('vendorToken');
    const vendorInfo = localStorage.getItem('vendorInfo');

    if (!vendorToken || !vendorInfo) {
      toast.error("Please login to access vendor dashboard");
      navigate("/vendor-login");
      return;
    }

    try {
      const parsedInfo = JSON.parse(vendorInfo);
      setVendorInfo(parsedInfo);
      Promise.all([
        vendorApiService.getVendorReferralDashboard().catch(() => null),
        vendorApiService.getVendorProfile().catch(() => null),
      ])
        .then(([dashboard, profileRes]) => {
          if (dashboard?.success) {
            setReferralData({
              summary: dashboard.summary || { totalSales: 0, totalCommission: 0, totalOrders: 0 },
              activeLinks: dashboard.activeLinks || 0,
              recentSales: dashboard.recentSales || [],
            });
          }
          if (profileRes?.success && profileRes.vendor) {
            setVendorInfo((prev) => ({
              ...prev,
              ...profileRes.vendor,
            }));
            try {
              localStorage.setItem('vendorInfo', JSON.stringify({ ...parsedInfo, ...profileRes.vendor }));
            } catch {}
          }
        })
        .finally(() => setIsLoading(false));
    } catch (error) {
      console.error("Error parsing vendor info:", error);
      localStorage.removeItem('vendorToken');
      localStorage.removeItem('vendorInfo');
      toast.error("Session expired. Please login again.");
      navigate("/vendor-login");
    }
  }, [navigate]);

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  if (!vendorInfo) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-6xl mx-auto px-4">
        <div className="bg-white rounded-lg shadow-lg p-6">
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Vendor Dashboard</h1>
            <p className="text-gray-600">Welcome back, {vendorInfo.vendorName}!</p>
          </div>

          {/* Status Card */}
          <div className="bg-white rounded-lg shadow p-6 mb-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold text-gray-900">Account Status</h2>
                <p className="text-gray-600">Your vendor account information</p>
              </div>
              <div className={`px-4 py-2 rounded-full text-sm font-semibold ${
                vendorInfo.status === 'approved' ? 'bg-green-100 text-green-800' :
                vendorInfo.status === 'rejected' ? 'bg-red-100 text-red-800' :
                'bg-yellow-100 text-yellow-800'
              }`}>
                {vendorInfo.status.toUpperCase()}
              </div>
            </div>
            
            <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <p className="text-sm text-gray-600">Business Name</p>
                <p className="font-medium text-gray-900">{vendorInfo.businessName}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Vendor Name</p>
                <p className="font-medium text-gray-900">{vendorInfo.vendorName}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Email</p>
                <p className="font-medium text-gray-900">{vendorInfo.email}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Platform Charge</p>
                <p className="font-medium text-gray-900">{vendorInfo.platformCommission ?? 10}%</p>
              </div>
              <div className="md:col-span-2">
                <p className="text-sm text-gray-600">Warehouse Pickup Address</p>
                {vendorInfo.pickupAddress?.street ? (
                  <p className="font-medium text-emerald-700 text-sm flex items-center mt-0.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 mr-2 flex-shrink-0"></span>
                    <span className="truncate">{vendorInfo.pickupAddress.street}, {vendorInfo.pickupAddress.city} ({vendorInfo.pickupAddress.pincode})</span>
                  </p>
                ) : (
                  <button
                    onClick={() => navigate('/vendor/profile')}
                    className="text-amber-700 hover:text-amber-800 text-sm font-semibold flex items-center mt-0.5 hover:underline"
                  >
                    <span className="w-2 h-2 rounded-full bg-amber-500 mr-2 flex-shrink-0"></span>
                    ⚠️ Not Configured — Setup Pickup Address →
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Missing Pickup Address Warning Banner */}
          {!vendorInfo.pickupAddress?.street && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <div className="flex items-start space-x-3">
                <span className="text-xl">📍</span>
                <div>
                  <h4 className="font-semibold text-amber-900 text-sm">
                    Action Required: Configure Courier Pickup Address
                  </h4>
                  <p className="text-xs text-amber-800 mt-0.5">
                    Your physical warehouse address is required by BlueDart to schedule parcel pickups. Please provide your dispatch location to avoid fulfillment delays.
                  </p>
                </div>
              </div>
              <button
                onClick={() => navigate("/vendor/profile")}
                className="whitespace-nowrap px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold shadow-sm transition self-start sm:self-center"
              >
                Configure Address
              </button>
            </div>
          )}

          {/* Actions Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Product Requests */}
            <div className="bg-gradient-to-br from-orange-50 to-orange-100 border border-orange-200 rounded-lg p-6 hover:shadow-lg transition-shadow">
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 bg-orange-500 rounded-lg flex items-center justify-center">
                  <span className="text-white text-xl">📦</span>
                </div>
                <span className="text-orange-600 text-sm font-semibold">NEW</span>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Product Requests</h3>
              <p className="text-gray-600 mb-4">Submit products for admin approval and track their status</p>
              <div className="space-y-2">
                <button 
                  onClick={() => navigate('/vendor/product-request/new')}
                  disabled={vendorInfo.status !== 'approved'}
                  className="w-full px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  Create Request
                </button>
               
              </div>
            </div>

            {/* Order Management */}
            <div className="bg-gradient-to-br from-emerald-50 to-emerald-100 border border-emerald-200 rounded-lg p-6 hover:shadow-lg transition-shadow">
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 bg-emerald-500 rounded-lg flex items-center justify-center">
                  <span className="text-white text-xl">🚚</span>
                </div>
                <span className="text-emerald-600 text-sm font-semibold">ORDERS</span>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Order Management</h3>
              <p className="text-gray-600 mb-4">Update order status (Processing, Out for Delivery, Delivered) and view timestamps</p>
              <div className="space-y-2">
                <button 
                  onClick={() => navigate('/vendor/orders')}
                  disabled={vendorInfo.status !== 'approved'}
                  className="w-full px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition font-medium"
                >
                  Manage Orders & Status
                </button>
              </div>
            </div>

            {/* Manage Products */}
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 border border-blue-200 rounded-lg p-6 hover:shadow-lg transition-shadow">
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 bg-blue-500 rounded-lg flex items-center justify-center">
                  <span className="text-white text-xl">🛍️</span>
                </div>
                <span className="text-blue-600 text-sm font-semibold">MANAGE</span>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Manage Products</h3>
              <p className="text-gray-600 mb-4">Add, edit, and manage your approved products</p>
              <div className="space-y-2">
                <button 
                  onClick={() => navigate('/vendor/manage-products')}
                  disabled={vendorInfo.status !== 'approved'}
                  className="w-full px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  My Products
                </button>
                <button 
                  onClick={() => navigate('/vendor/product-requests')}
                  className="w-full px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition"
                >
                  Product Requests
                </button>
              </div>
            </div>


            {/* Account Settings */}
            <div className="bg-gradient-to-br from-gray-50 to-gray-100 border border-gray-200 rounded-lg p-6 hover:shadow-lg transition-shadow">
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 bg-gray-500 rounded-lg flex items-center justify-center">
                  <span className="text-white text-xl">⚙️</span>
                </div>
                <span className="text-gray-600 text-sm font-semibold">SETTINGS</span>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Profile & Pickup Address</h3>
              <p className="text-gray-600 mb-4">View business details and configure courier warehouse address</p>
              <button 
                onClick={() => navigate('/vendor/profile')}
                className="w-full px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-800 transition font-medium text-sm"
              >
                Manage Profile & Address
              </button>
            </div>

            {/* Analytics */}
            {/* <div className="bg-gradient-to-br from-purple-50 to-purple-100 border border-purple-200 rounded-lg p-6 hover:shadow-lg transition-shadow">
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 bg-purple-500 rounded-lg flex items-center justify-center">
                  <span className="text-white text-xl">📊</span>
                </div>
                <span className="text-purple-600 text-sm font-semibold">ANALYTICS</span>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Sales Analytics</h3>
              <p className="text-gray-600 mb-4">View your sales performance and insights</p>
              <button 
                onClick={() => navigate('/vendor/analytics')}
                className="w-full px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 transition"
              >
                View Analytics
              </button>
            </div> */}

            {/* Support */}
            {/* <div className="bg-gradient-to-br from-teal-50 to-teal-100 border border-teal-200 rounded-lg p-6 hover:shadow-lg transition-shadow">
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 bg-teal-500 rounded-lg flex items-center justify-center">
                  <span className="text-white text-xl">🆘</span>
                </div>
                <span className="text-teal-600 text-sm font-semibold">SUPPORT</span>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Help & Support</h3>
              <p className="text-gray-600 mb-4">Get help with your vendor account</p>
              <button 
                onClick={() => navigate('/vendor/support')}
                className="w-full px-4 py-2 bg-teal-500 text-white rounded-lg hover:bg-teal-600 transition"
              >
                Get Help
              </button>
            </div> */}
          </div>

          {/* Pending Approval Notice */}
          {vendorInfo.status !== 'approved' && (
            <div className="mt-6 bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="ml-3">
                  <p className="text-sm font-medium text-yellow-800">
                    {vendorInfo.status === 'pending' 
                      ? "Your account is under review"
                      : "Your account has been rejected"
                    }
                  </p>
                  <p className="text-sm text-yellow-700 mt-1">
                    {vendorInfo.status === 'pending' 
                      ? "Please wait for admin approval. You will be notified once your account is approved. In the meantime, you can prepare your product requests."
                      : "Your account has been rejected. Please contact support for more information."
                    }
                  </p>
                  {vendorInfo.status === 'rejected' && (
                    <button 
                      onClick={() => navigate('/vendor-support')}
                      className="mt-2 text-sm text-yellow-600 hover:text-yellow-800 font-medium"
                    >
                      Contact Support →
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Quick Stats */}
          {vendorInfo.status === 'approved' && (
            <div className="mt-6 grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-white border border-gray-200 rounded-lg p-4">
                <h4 className="text-sm font-medium text-gray-600">Total Products</h4>
                <p className="text-2xl font-bold text-gray-900">{referralData.activeLinks}</p>
              </div>
              <div className="bg-white border border-gray-200 rounded-lg p-4">
                <h4 className="text-sm font-medium text-gray-600">Referral Orders</h4>
                <p className="text-2xl font-bold text-yellow-600">{referralData.summary.totalOrders}</p>
              </div>
              <div className="bg-white border border-gray-200 rounded-lg p-4">
                <h4 className="text-sm font-medium text-gray-600">Referral Sales</h4>
                <p className="text-2xl font-bold text-green-600">₹{Number(referralData.summary.totalSales || 0).toFixed(2)}</p>
              </div>
              <div className="bg-white border border-gray-200 rounded-lg p-4">
                <h4 className="text-sm font-medium text-gray-600">Referral Earnings</h4>
                <p className="text-2xl font-bold text-blue-600">₹{Number(referralData.summary.totalCommission || 0).toFixed(2)}</p>
              </div>
            </div>
          )}

          {vendorInfo.status === 'approved' && referralData.recentSales.length > 0 ? (
            <div className="mt-6 rounded-lg border border-gray-200 bg-white p-4">
              <h3 className="text-lg font-semibold text-gray-900">Recent Referral Sales</h3>
              <div className="mt-4 space-y-3">
                {referralData.recentSales.map((sale) => (
                  <div key={sale._id} className="flex flex-col gap-1 rounded-lg border border-gray-100 p-3 md:flex-row md:items-center md:justify-between">
                    <div>
                      <p className="font-medium text-gray-900">{sale.productId?.name || sale.assignedProductId}</p>
                      <p className="text-sm text-gray-500">{sale.customerName || sale.customerEmail || sale.orderId}</p>
                    </div>
                    <div className="text-sm text-gray-700">
                      Sale ₹{Number(sale.orderAmount || 0).toFixed(2)} | Referral Earnings ₹{Number(sale.commissionAmount || 0).toFixed(2)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <VendorPayoutPanel />
        </div>
      </div>
    </div>
  );
};

export default VendorDashboard;
