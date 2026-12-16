import axios from 'axios';

// Create axios instance for vendor API calls
const vendorApi = axios.create({
  baseURL: import.meta.env.VITE_BACKEND_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token if available
vendorApi.interceptors.request.use(
  (config) => {
    // Try to get vendor token first, then fall back to user token
    const vendorToken = localStorage.getItem('vendorToken');
    const userToken = localStorage.getItem('userToken');
    const token = vendorToken || userToken;
    
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to dispatch session-expired on 401
vendorApi.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      window.dispatchEvent(new CustomEvent('session-expired'));
    }
    return Promise.reject(error);
  }
);

// Vendor registration API endpoints
export const vendorApiService = {
  // Register a new vendor
  registerVendor: async (vendorData) => {
    try {
      const response = await vendorApi.post('/api/vendor/register', vendorData);
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Registration failed' };
    }
  },

  // Check if phone number already exists
  checkVendorPhone: async (phone) => {
    try {
      const response = await vendorApi.post('/api/vendor/check-vendor-phone', { phone });
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error checking phone number' };
    }
  },

  // Send OTP to phone number
  sendOtp: async (phone) => {
    try {
      const response = await vendorApi.post('/api/vendor/send-otp', { phone });
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error sending OTP' };
    }
  },

  // Verify OTP
  verifyOtp: async (phone, otp) => {
    try {
      const response = await vendorApi.post('/api/vendor/verify-otp', { phone, otp });
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error verifying OTP' };
    }
  },

  // Resend OTP
  resendOtp: async (phone) => {
    try {
      const response = await vendorApi.post('/api/vendor/send-otp', { phone });
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error resending OTP' };
    }
  },

  // Update vendor onboarding progress
  updateVendorOnboarding: async (phone, step, formData) => {
    try {
      const response = await vendorApi.post('/api/vendor/update-vendor-onboarding', {
        phone,
        step,
        formData
      });
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error saving progress' };
    }
  },

  // Get pending vendors for approval
  getPendingVendors: async () => {
    try {
      const response = await vendorApi.get('/api/vendor/pending-vendors');
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error fetching pending vendors' };
    }
  },

  // Approve vendor
  approveVendor: async (vendorId) => {
    try {
      const response = await vendorApi.post(`/api/vendor/approve-vendor/${vendorId}`);
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error approving vendor' };
    }
  },

  // Reject vendor
  rejectVendor: async (vendorId, reason) => {
    try {
      const response = await vendorApi.post(`/api/vendor/reject-vendor/${vendorId}`, { reason });
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error rejecting vendor' };
    }
  },

  // Get all vendors
  getAllVendors: async () => {
    try {
      const response = await vendorApi.get('/api/vendor/all-vendors');
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error fetching vendors' };
    }
  },

  // Vendor login
  loginVendor: async (email, password) => {
    try {
      const response = await vendorApi.post('/api/vendor/login', { email, password });
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Login failed' };
    }
  },

  // Vendor OTP login
  loginVendorWithOTP: async (phone, otp) => {
    try {
      const response = await vendorApi.post('/api/vendor/login-otp', { phone, otp });
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'OTP login failed' };
    }
  },

  // Product Request Management
  createProductRequest: async (productData) => {
    try {
      const response = await vendorApi.post('/api/vendor/product-requests', productData);
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error creating product request' };
    }
  },

  getVendorProductRequests: async () => {
    try {
      const response = await vendorApi.get('/api/vendor/product-requests');
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error fetching product requests' };
    }
  },

  getProductRequestById: async (requestId) => {
    try {
      const response = await vendorApi.get(`/api/vendor/product-requests/${requestId}`);
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error fetching product request' };
    }
  },

  updateProductRequest: async (requestId, productData) => {
    try {
      const response = await vendorApi.put(`/api/vendor/product-requests/${requestId}`, productData);
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error updating product request' };
    }
  },

  cancelProductRequest: async (requestId) => {
    try {
      const response = await vendorApi.put(`/api/vendor/product-requests/${requestId}/cancel`);
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error cancelling product request' };
    }
  },

  deleteProductRequest: async (requestId) => {
    try {
      const response = await vendorApi.delete(`/api/vendor/product-requests/${requestId}`);
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error deleting product request' };
    }
  },

  // Admin Product Request Management
  getAllProductRequests: async (status, vendorId) => {
    try {
      const params = {};
      if (status) params.status = status;
      if (vendorId) params.vendorId = vendorId;
      
      const response = await vendorApi.get('/api/vendor/product-requests/admin/all', { params });
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error fetching product requests' };
    }
  },

  getProductRequestByIdAdmin: async (requestId) => {
    try {
      const response = await vendorApi.get(`/api/vendor/product-requests/admin/${requestId}`);
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error fetching product request' };
    }
  },

  approveProductRequest: async (requestId, data = {}) => {
    try {
      const payload = typeof data === 'string'
        ? { sku: data, SKU: data, productSku: data }
        : {
            ...data,
            sku: data?.sku || data?.SKU || data?.productSku,
            SKU: data?.SKU || data?.sku || data?.productSku,
            productSku: data?.productSku || data?.sku || data?.SKU,
          };
      const response = await vendorApi.put(`/api/vendor/product-requests/admin/${requestId}/approve`, payload);
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error approving product request' };
    }
  },

  updateProductRequestAdmin: async (requestId, productData) => {
    try {
      const response = await vendorApi.put(`/api/vendor/product-requests/admin/${requestId}`, productData);
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error updating product request' };
    }
  },

  rejectProductRequest: async (requestId, reason) => {
    try {
      const payload = typeof reason === 'object' && reason !== null
        ? {
            reason: reason.reason || reason.rejectionReason,
            rejectionReason: reason.rejectionReason || reason.reason,
          }
        : {
            reason: String(reason || ''),
            rejectionReason: String(reason || ''),
          };
      const response = await vendorApi.put(`/api/vendor/product-requests/admin/${requestId}/reject`, payload);
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error rejecting product request' };
    }
  },

  getProductRequestStats: async () => {
    try {
      const response = await vendorApi.get('/api/vendor/product-requests/admin/stats');
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error fetching product request stats' };
    }
  },

  // Get vendor products
  getVendorProducts: async () => {
    try {
      const response = await vendorApi.get('/api/vendor/products');
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error fetching vendor products' };
    }
  },

  // Get vendor orders
  getVendorOrders: async () => {
    try {
      const response = await vendorApi.get('/api/vendor/orders');
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error fetching vendor orders' };
    }
  },

  // Get vendor order detail
  getVendorOrderById: async (orderId) => {
    try {
      const response = await vendorApi.get(`/api/vendor/orders/${orderId}`);
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error fetching order detail' };
    }
  },

  // Update order status (unidirectional progression with timestamp tracking)
  updateVendorOrderStatus: async (orderId, status, note = '') => {
    try {
      const response = await vendorApi.put(`/api/vendor/orders/${orderId}/status`, { status, note });
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error updating order status' };
    }
  },

  getVendorReferralDashboard: async () => {
    try {
      const response = await vendorApi.get('/api/referrals/vendor/dashboard');
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error fetching referral dashboard' };
    }
  },

  getVendorSharedProducts: async () => {
    try {
      const response = await vendorApi.get('/api/referrals/vendor/shared-products');
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error fetching shared products' };
    }
  },

  // Get vendor profile (including pickup address)
  getVendorProfile: async () => {
    try {
      const response = await vendorApi.get('/api/vendor/profile');
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error fetching vendor profile' };
    }
  },

  // Update vendor profile and pickup address
  updateVendorProfile: async (profileData) => {
    try {
      const response = await vendorApi.put('/api/vendor/profile', profileData);
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error updating vendor profile' };
    }
  },

  // Remove vendor pickup address
  removeVendorPickupAddress: async () => {
    try {
      const response = await vendorApi.put('/api/vendor/profile', {
        pickupAddress: null,
        removePickupAddress: true,
      });
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error removing pickup address' };
    }
  },

  // Image upload
  uploadImage: async (imageFile) => {
    try {
      const formData = new FormData();
      formData.append('image', imageFile);
      
      const response = await vendorApi.post('/api/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error uploading image' };
    }
  },

  // Process product image
  processProductImage: async (imageFile, logoUrl) => {
    try {
      const formData = new FormData();
      formData.append('image', imageFile);
      if (logoUrl) {
        formData.append('logoUrl', logoUrl);
      }
      
      const response = await vendorApi.post('/api/upload/process-product', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Error processing image' };
    }
  },

  getVendorPayouts: async (params = {}) => {
    try {
      const baseUrl = import.meta.env.VITE_ADMIN_API_URL || import.meta.env.VITE_BACKEND_URL;
      const response = await vendorApi.get('/vendor/payouts', { baseURL: baseUrl, params });
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Unable to load payout history' };
    }
  },

  requestVendorPayout: async (amountRupees) => {
    try {
      const baseUrl = import.meta.env.VITE_ADMIN_API_URL || import.meta.env.VITE_BACKEND_URL;
      const response = await vendorApi.post('/vendor/payouts', { amountRupees }, { baseURL: baseUrl });
      return response.data;
    } catch (error) {
      throw error.response?.data || { message: 'Unable to submit withdrawal request' };
    }
  }
};

export default vendorApi;
