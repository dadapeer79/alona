// ============================================
// API HELPER - Axios instance
// ============================================
import axios from 'axios';
import { getApiBaseUrl } from './apiBaseUrl';
import { supabase } from './supabase';

const api = axios.create({
  baseURL: getApiBaseUrl(),
  withCredentials: true,
  timeout: 8000,
});

// Request interceptor - retrieve authoritative access token from active Supabase session
api.interceptors.request.use(async (config) => {
  if (typeof window !== 'undefined') {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        config.headers.Authorization = `Bearer ${session.access_token}`;
      }
    } catch (err) {
      console.warn('Failed to retrieve Supabase session:', err?.message);
    }

    // Get or create visitor ID for public session attribution
    let visitorId = localStorage.getItem('alona-visitor-id');
    if (!visitorId) {
      visitorId = `v_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('alona-visitor-id', visitorId);
    }
    config.headers['x-visitor-id'] = visitorId;
  }
  return config;
});

// Response interceptor - handle expired/unauthorized responses cleanly without hijacking public routes
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401 && typeof window !== 'undefined') {
      const { data: { session } } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      if (!session) {
        localStorage.removeItem('alona-auth');
        if (window.location.pathname.startsWith('/admin') && !window.location.pathname.startsWith('/admin/login')) {
          window.location.href = '/admin/login';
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

// ─── WhatsApp-First Stateless Checkout API ────
export const checkoutAPI = {
  prepareWhatsApp: (data) => api.post('/checkout/prepare-whatsapp', data),
};

// ─── Location API ────────────────────────────
export const locationAPI = {
  reverseGeocode: (lat, lon) => api.get('/location/reverse', { params: { lat, lon } }),
};

// ─── Contact API ─────────────────────────────
export const contactAPI = {
  submit: (data) => api.post('/contact', data),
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
  update: (data) => api.put('/reviews', data),
  getAllAdmin: () => api.get('/reviews'),
  moderate: (id, is_approved) => api.patch('/reviews', { id, is_approved }),
  delete: (id) => api.delete('/reviews', { params: { id } }),
};

// ─── Coupon API ───────────────────────────────
export const couponAPI = {
  validate: (code, orderAmount, storeId, extra = {}) => api.post('/coupons/validate', {
    code,
    orderAmount,
    ...(storeId ? { store_id: storeId, storeId } : {}),
    ...(extra?.storeIds ? { storeIds: extra.storeIds } : {}),
    ...(extra?.storeSubtotals ? { storeSubtotals: extra.storeSubtotals } : {}),
  }),
  // Admin
  getAll: () => api.get('/coupons'),
  create: (data) => api.post('/coupons', data),
  update: (id, data) => api.patch(`/coupons/${id}`, data),
  delete: (id) => api.delete(`/coupons/${id}`),
};

// ─── Store & Marketplace Discovery API ─────────
export const storeAPI = {
  getAll: (params) => api.get('/stores', { params }),
  getBySlug: (slug) => api.get(`/stores/${slug}`),
};

export const searchAPI = {
  search: (params) => api.get('/search', { params }),
};

export const wholesaleAPI = {
  getAll: (params) => api.get('/wholesale', { params }),
};

export const customizationAPI = {
  getAll: (params) => api.get('/customization', { params }),
};

export const sellerApplicationAPI = {
  submit: (data) => api.post('/seller-applications', data),
};

export const enquiryAPI = {
  submit: (data) => api.post('/enquiries', data),
  uploadReference: (data) => api.post('/enquiries/upload-reference', data),
};

// ─── Admin Phase 2 Marketplace Management APIs ─
export const adminMarketplaceAPI = {
  // Seller applications review & approval
  getSellerApplications: (params) => api.get('/admin/seller-applications', { params }),
  getSellerApplication: (id) => api.get(`/admin/seller-applications/${id}`),
  reviewSellerApplication: (id, data) => api.patch(`/admin/seller-applications/${id}`, data),

  // Store directory, seller-to-store assignment, status & ranking
  getStores: (params) => api.get('/admin/stores', { params }),
  getStore: (id) => api.get(`/admin/stores/${id}`),
  createStore: (data) => api.post('/admin/stores', data),
  updateStore: (id, data) => api.patch(`/admin/stores/${id}`, data),
  deleteStore: (id) => api.delete(`/admin/stores/${id}`),

  // Marketplace locations / hubs
  getLocations: () => api.get('/admin/locations'),
  createLocation: (data) => api.post('/admin/locations', data),
  updateLocation: (data) => api.patch('/admin/locations', data),
  deleteLocation: (id) => api.delete('/admin/locations', { params: { id } }),

  // Admin retail, wholesale & customization management
  getProducts: (params) => api.get('/admin/products', { params }),
  createProduct: (data) => api.post('/admin/products', data),
  getWholesale: (params) => api.get('/admin/wholesale', { params }),
  createWholesale: (data) => api.post('/admin/wholesale', data),
  updateWholesale: (id, data) => api.patch(`/admin/wholesale/${id}`, data),
  deleteWholesale: (id) => api.delete(`/admin/wholesale/${id}`),
  getCustomization: (params) => api.get('/admin/customization', { params }),
  createCustomization: (data) => api.post('/admin/customization', data),
  updateCustomization: (id, entity, data) => api.patch(`/admin/customization/${id}?entity=${entity}`, data),
  deleteCustomization: (id, entity) => api.delete(`/admin/customization/${id}?entity=${entity}`),

  // Enquiries, quotations & conversion to order
  getEnquiries: (params) => api.get('/admin/enquiries', { params }),
  getEnquiry: (id) => api.get(`/admin/enquiries/${id}`),
  updateEnquiry: (id, data) => api.patch(`/admin/enquiries/${id}`, data),
  deleteEnquiry: (id) => api.delete(`/admin/enquiries/${id}`),
  getQuotations: (params) => api.get('/admin/quotations', { params }),
  getQuotation: (id) => api.get(`/admin/quotations/${id}`),
  createQuotation: (data) => api.post('/admin/quotations', data),
  updateQuotation: (id, data) => api.patch(`/admin/quotations/${id}`, data),
  deleteQuotation: (id) => api.delete(`/admin/quotations/${id}`),

  // Featured placements, ranking & expiry
  getPromotions: (params) => api.get('/admin/promotions', { params }),
  createPromotion: (data) => api.post('/admin/promotions', data),
  expireStalePromotions: () => api.post('/admin/promotions', { action: 'expire_stale' }),
  updatePromotion: (id, data) => api.patch(`/admin/promotions/${id}`, data),
  deletePromotion: (id) => api.delete(`/admin/promotions/${id}`),
};

// ─── Newsletter API ──────────────────────────
export const newsletterAPI = {
  subscribe: (email) => api.post('/newsletter/subscribe', { email }),
};

// ─── Upload API ───────────────────────────────
export const uploadAPI = {
  uploadProductImages: (payload) => api.post('/upload/products', payload, {
    timeout: 60000,
  }),
};

export default api;
