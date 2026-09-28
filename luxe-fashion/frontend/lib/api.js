// ============================================
// API HELPER - Axios instance
// ============================================
import axios from 'axios';
import { getApiBaseUrl } from './apiBaseUrl';

const api = axios.create({
  baseURL: getApiBaseUrl(),
  withCredentials: true,
  timeout: 5000,
});

// Request interceptor - add token
api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    let token = null;
    
    // Try to get token from Zustand store state first
    try {
      const raw = localStorage.getItem('alona-auth');
      if (raw) {
        const authData = JSON.parse(raw);
        // Zustand persist format: { state: { token: "..." } }
        token = authData?.state?.token;
        if (!token) {
          // Fallback: legacy format or direct token
          token = authData?.token;
        }
      }
    } catch (_error) {
      console.error('Auth token parse error:', _error);
      localStorage.removeItem('alona-auth');
    }

    // Get or create visitor ID
    let visitorId = localStorage.getItem('alona-visitor-id');
    if (!visitorId) {
      visitorId = `v_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('alona-visitor-id', visitorId);
    }

    config.headers['x-visitor-id'] = visitorId;

    // Attach token with Bearer scheme
    if (token && typeof token === 'string' && token.length > 0) {
      config.headers.Authorization = `Bearer ${token}`;
      console.debug('API Request with auth token');
    } else {
      console.debug('API Request without auth token - will likely get 401');
    }
  }
  return config;
});

// Response interceptor - handle errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Clear auth and redirect to login
      if (typeof window !== 'undefined') {
        localStorage.removeItem('alona-auth');
        // Only redirect if not already on login page
        if (!window.location.pathname.startsWith('/login')) {
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

// ─── Product API ──────────────────────────────
export const productAPI = {
  getAll: (params) => api.get('/products', { params }),
  getOne: (slug) => api.get(`/products/${slug}`),
  create: (data) => api.post('/products', data),
  update: (id, data) => api.put(`/products/${id}`, data),
  delete: (id) => api.delete(`/products/${id}`),
  updateFlags: (id, flags) => api.patch(`/products/${id}/flags`, flags),
};

// ─── Auth API ─────────────────────────────────
export const authAPI = {
  register: (payload) => api.post('/auth/register', payload),
  loginWithPassword: (identifier, password) => api.post('/auth/login-password', { identifier, password }),
  sendOTP: (phone) => api.post('/auth/send-otp', { phone }),
  verifyOTP: (phone, otp, name) => api.post('/auth/verify-otp', { phone, otp, name }),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (email, otp, password) => api.post('/auth/reset-password', { email, otp, password }),
  getMe: () => api.get('/auth/me'),
  logout: () => api.post('/auth/logout'),
};

// ─── Order API ────────────────────────────────
export const orderAPI = {
  create: (data) => api.post('/orders', data),
  getMyOrders: () => api.get('/orders/my-orders'),
  getOne: (orderId) => api.get(`/orders/${orderId}`),
  confirmPayment: (orderId, txnId, paidAmount) => api.patch(`/orders/${orderId}/confirm-payment`, { upiTransactionId: txnId, paidAmount }),
  // Admin
  getAll: (params) => api.get('/orders', { params }),
  updateStatus: (id, data) => api.patch(`/orders/${id}/status`, data),
};

// ─── User API ─────────────────────────────────
export const userAPI = {
  getProfile: () => api.get('/users/profile'),
  updateProfile: (data) => api.put('/users/profile', data),
  toggleWishlist: (productId) => api.post(`/users/wishlist/${productId}`),
  addAddress: (data) => api.post('/users/addresses', data),
  updateAddress: (id, data) => api.put(`/users/addresses/${id}`, data),
  deleteAddress: (id) => api.delete(`/users/addresses/${id}`),
};

// ─── Admin API ────────────────────────────────
export const adminAPI = {
  getDashboard: () => api.get('/admin/dashboard'),
  getSettings: () => api.get('/admin/settings'),
  updateSettings: (data) => api.put('/admin/settings', data),
  getUsers: (params) => api.get('/admin/users', { params }),
  getVerifiedUsers: (params) => api.get('/admin/verified-users', { params }),
  toggleUser: (id) => api.patch(`/admin/users/${id}/toggle`),
  getNewsletter: () => api.get('/admin/newsletter'),
};

// ─── Review API ───────────────────────────────
export const reviewAPI = {
  getByProduct: (productId) => api.get(`/reviews/product/${productId}`),
  create: (data) => api.post('/reviews', data),
};

// ─── Coupon API ───────────────────────────────
export const couponAPI = {
  validate: (code, orderAmount) => api.post('/coupons/validate', { code, orderAmount }),
  // Admin
  getAll: () => api.get('/coupons'),
  create: (data) => api.post('/coupons', data),
  delete: (id) => api.delete(`/coupons/${id}`),
};

// ─── Payment API ─────────────────────────────
export const paymentAPI = {
  getUPIDetails: () => api.get('/payment/upi-details'),
  generateUPILink: (orderId, amount) => api.post('/payment/generate-upi-link', { orderId, amount }),
};

// ─── Newsletter API ──────────────────────────
export const newsletterAPI = {
  subscribe: (email) => api.post('/newsletter/subscribe', { email }),
};

// ─── Upload API ───────────────────────────────
export const uploadAPI = {
  uploadProductImages: (formData) => api.post('/upload/products', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  }),
  uploadBanner: (formData) => api.post('/upload/banner', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  }),
  uploadAvatar: (formData) => api.post('/upload/avatar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  }),
};

export default api;
