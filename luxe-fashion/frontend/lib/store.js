// ============================================
// STORE - Zustand Global State Management (Supabase)
// ============================================
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import toast from 'react-hot-toast';

// ─── Auth Store (Supabase) ────────────────────
export const useAuthStore = create(
  persist(
    (set) => ({
      user: null,

      setUser: (user) => set({ user }),

      logout: async () => {
        try {
          const { supabase } = await import('./supabase');
          await supabase.auth.signOut();
        } catch (error) {
          console.error('Logout error:', error);
        }
        set({ user: null });
        toast.success('Logged out successfully');
      },
    }),
    { name: 'alona-auth', partialize: (state) => ({ user: state.user }) }
  )
);

// ─── Cart Store ──────────────────────────────
export const useCartStore = create(
  persist(
    (set, get) => ({
      items: [],

      addToCart: (product, size, color, quantity = 1) => {
        const { items } = get();
        // Use 'id' (Supabase) or '_id' (legacy) as identifier
        const pid = product.id || product._id;
        const key = `${pid}-${size}-${color}`;
        const existing = items.find(i => {
          const iid = i.id || i._id;
          return `${iid}-${i.selectedSize}-${i.selectedColor}` === key;
        });

        if (existing) {
          set({ items: items.map(i => {
            const iid = i.id || i._id;
            return `${iid}-${i.selectedSize}-${i.selectedColor}` === key
              ? { ...i, qty: i.qty + quantity }
              : i;
          })});
        } else {
          set({ items: [...items, { ...product, selectedSize: size, selectedColor: color, qty: quantity }] });
        }
        toast.success('Added to cart!', { icon: '🛍️' });
      },

      removeFromCart: (productId, size, color) => {
        set({ items: get().items.filter(i => {
          const iid = i.id || i._id;
          return !(iid === productId && i.selectedSize === size && i.selectedColor === color);
        })});
      },

      updateQty: (productId, size, color, qty) => {
        if (qty <= 0) {
          get().removeFromCart(productId, size, color);
          return;
        }
        set({ items: get().items.map(i => {
          const iid = i.id || i._id;
          return iid === productId && i.selectedSize === size && i.selectedColor === color
            ? { ...i, qty }
            : i;
        })});
      },

      clearCart: () => set({ items: [], appliedCoupon: null }),

      appliedCoupon: null,

      applyCoupon: (coupon) => set({ appliedCoupon: coupon }),
      removeCoupon: () => set({ appliedCoupon: null }),


      getTotalItems: () => get().items.reduce((sum, i) => sum + i.qty, 0),
      getSubtotal: () => get().items.reduce((sum, i) => sum + (i.sale_price || i.salePrice || i.price) * i.qty, 0),
      getDiscountAmount: () => {
        const subtotal = get().getSubtotal();
        const coupon = get().appliedCoupon;
        if (!coupon) return 0;
        
        let discount = 0;
        if (coupon.discountType === 'percentage' || coupon.discount_type === 'percentage') {
          discount = subtotal * ((coupon.discountValue || coupon.discount_value) / 100);
          const maxDiscount = coupon.maxDiscount || coupon.max_discount;
          if (maxDiscount && discount > maxDiscount) {
            discount = maxDiscount;
          }
        } else {
          discount = coupon.discountValue || coupon.discount_value || 0;
        }
        
        // Ensure discount is not greater than subtotal
        return Math.min(discount, subtotal);
      },
      getFinalTotal: () => {
        return get().getSubtotal() - get().getDiscountAmount();
      },
    }),
    { name: 'alona-cart' }
  )
);

// ─── Wishlist Store ──────────────────────────
export const useWishlistStore = create(
  persist(
    (set, get) => ({
      items: [],

      toggle: (product) => {
        const { items } = get();
        const pid = product.id || product._id;
        const exists = items.find(i => (i.id || i._id) === pid);

        if (exists) {
          set({ items: items.filter(i => (i.id || i._id) !== pid) });
          toast.success('Removed from wishlist');
        } else {
          set({ items: [...items, product] });
          toast.success('Added to wishlist!', { icon: '❤️' });
        }
      },

      isWishlisted: (productId) => get().items.some(i => (i.id || i._id) === productId),
    }),
    { name: 'alona-wishlist' }
  )
);

// ─── UI Store ────────────────────────────────
export const useUIStore = create((set) => ({
  isCartOpen: false,
  isSearchOpen: false,
  isMobileMenuOpen: false,

  openCart: () => set({ isCartOpen: true }),
  closeCart: () => set({ isCartOpen: false }),
  toggleCart: () => set(s => ({ isCartOpen: !s.isCartOpen })),

  openSearch: () => set({ isSearchOpen: true }),
  closeSearch: () => set({ isSearchOpen: false }),

  openMobileMenu: () => set({ isMobileMenuOpen: true }),
  closeMobileMenu: () => set({ isMobileMenuOpen: false }),
}));
