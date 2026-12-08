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
const resolveCartItemStore = (item) => {
  if (!item) return null;
  const id = item.store_id || item.store?.id || null;
  const name = item.store?.name || item.brand || 'ALONA LABEL';
  const slug = item.store?.slug || (item.store?.is_alona_official ? 'alona-label' : null);
  return {
    id,
    name,
    slug,
    store_code: item.store?.store_code || null,
    is_alona_official: Boolean(item.store?.is_alona_official),
    is_verified: Boolean(item.store?.is_verified),
  };
};

export const useCartStore = create(
  persist(
    (set, get) => ({
      items: [],
      storeConflict: null,

      getCartStore: () => {
        const { items } = get();
        if (!items || items.length === 0) return null;
        return resolveCartItemStore(items[0]);
      },
      getCartStores: () => {
        const { items } = get();
        const groups = new Map();
        for (const item of items || []) {
          const st = resolveCartItemStore(item);
          const sid = st?.id || 'unassigned';
          const unitPrice = Number(item.sale_price ?? item.salePrice ?? item.price ?? 0);
          const lineSub = Math.round(unitPrice * (item.qty || 1) * 100) / 100;
          if (!groups.has(sid)) {
            groups.set(sid, {
              id: st?.id || null,
              name: st?.name || 'Marketplace Store',
              slug: st?.slug || null,
              store_code: st?.store_code || null,
              subtotal: 0,
              itemCount: 0,
              items: [],
            });
          }
          const g = groups.get(sid);
          g.subtotal = Math.round((g.subtotal + lineSub) * 100) / 100;
          g.itemCount += item.qty || 1;
          g.items.push(item);
        }
        return Array.from(groups.values());
      },

      addToCart: (product, size, color, quantity = 1) => {
        const { items } = get();

        // Use 'id' (Supabase) or '_id' (legacy) as identifier
        const pid = product.id || product._id;
        const key = `${pid}-${size}-${color}`;
        const existing = items.find(i => {
          const iid = i.id || i._id;
          return `${iid}-${i.selectedSize}-${i.selectedColor}` === key;
        });

        const normalizedItem = {
          ...product,
          store_id: product.store_id || product.store?.id || null,
          store: product.store || null,
        };

        if (existing) {
          set({
            items: items.map(i => {
              const iid = i.id || i._id;
              return `${iid}-${i.selectedSize}-${i.selectedColor}` === key
                ? { ...i, qty: i.qty + quantity }
                : i;
            }),
            storeConflict: null,
          });
        } else {
          set({
            items: [...items, { ...normalizedItem, selectedSize: size, selectedColor: color, qty: quantity }],
            storeConflict: null,
          });
        }
        toast.success('Added to cart!', { icon: '🛍️' });
        return { added: true, conflict: false };
      },

      replaceCartWithPending: () => {
        const { storeConflict } = get();
        if (!storeConflict?.pending) {
          set({ storeConflict: null });
          return;
        }
        const { product, size, color, quantity } = storeConflict.pending;
        const normalizedItem = {
          ...product,
          store_id: product.store_id || product.store?.id || null,
          store: product.store || null,
        };
        set({
          items: [{ ...normalizedItem, selectedSize: size, selectedColor: color, qty: quantity }],
          appliedCoupon: null,
          storeConflict: null,
        });
        toast.success(`Switched cart to ${storeConflict.incomingStore?.name || 'selected store'}`, { icon: '🛍️' });
      },

      dismissStoreConflict: () => set({ storeConflict: null }),

      removeFromCart: (productId, size, color) => {
        const nextItems = get().items.filter(i => {
          const iid = i.id || i._id;
          return !(iid === productId && i.selectedSize === size && i.selectedColor === color);
        });
        set({
          items: nextItems,
          ...(nextItems.length === 0 ? { appliedCoupon: null } : {}),
        });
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

      clearCart: () => set({ items: [], appliedCoupon: null, storeConflict: null }),

      appliedCoupon: null,

      applyCoupon: (coupon) => set({ appliedCoupon: coupon }),
      removeCoupon: () => set({ appliedCoupon: null }),


      getTotalItems: () => get().items.reduce((sum, i) => sum + i.qty, 0),
      getSubtotal: () => get().items.reduce((sum, i) => sum + (i.sale_price || i.salePrice || i.price) * i.qty, 0),
      getDiscountAmount: () => {
        const { items, appliedCoupon: coupon } = get();
        if (!coupon) return 0;

        const targetStoreId = coupon.store_id || coupon.storeId || null;
        const eligibleSubtotal = targetStoreId
          ? (items || []).reduce((sum, i) => {
              const sid = i.store_id || i.store?.id || null;
              if (sid !== targetStoreId) return sum;
              return sum + Number(i.sale_price ?? i.salePrice ?? i.price ?? 0) * (i.qty || 1);
            }, 0)
          : get().getSubtotal();

        if (eligibleSubtotal <= 0) return 0;

        let discount = 0;
        if (coupon.discountType === 'percentage' || coupon.discount_type === 'percentage') {
          discount = eligibleSubtotal * ((coupon.discountValue || coupon.discount_value) / 100);
          const maxDiscount = coupon.maxDiscount || coupon.max_discount;
          if (maxDiscount && discount > maxDiscount) {
            discount = maxDiscount;
          }
        } else {
          discount = coupon.discountValue || coupon.discount_value || 0;
        }

        // Ensure discount is not greater than eligible store subtotal
        return Math.min(Math.round(discount * 100) / 100, eligibleSubtotal);
      },
      getFinalTotal: () => {
        return get().getSubtotal() - get().getDiscountAmount();
      },
    }),
    {
      name: 'alona-cart',
      partialize: (state) => ({ items: state.items, appliedCoupon: state.appliedCoupon }),
    }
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
