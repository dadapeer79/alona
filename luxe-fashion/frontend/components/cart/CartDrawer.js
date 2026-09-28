// ============================================
// CART DRAWER - Slide-in cart
// ============================================
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Link from 'next/link';
import Image from 'next/image';
import { useCartStore, useUIStore } from '../../lib/store';
import { supabase } from '../../lib/supabase';
import toast from 'react-hot-toast';

export default function CartDrawer() {
  const { isCartOpen, closeCart } = useUIStore();
  const { items, removeFromCart, updateQty, clearCart, getSubtotal, appliedCoupon, applyCoupon, removeCoupon, getDiscountAmount, getFinalTotal } = useCartStore();
  const subtotal = getSubtotal();
  const discount = getDiscountAmount();
  const finalTotal = getFinalTotal();
  
  const [couponInput, setCouponInput] = useState('');
  const [isApplying, setIsApplying] = useState(false);

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    setIsApplying(true);
    try {
      const { data: coupon, error } = await supabase
        .from('coupons')
        .select('*')
        .eq('code', couponInput.trim().toUpperCase())
        .single();
      
      if (error || !coupon) {
        // Fallback to legacy API if not in supabase
        const { couponAPI } = await import('../../lib/api');
        try {
          const res = await couponAPI.validate(couponInput.trim(), subtotal);
          if (res.data && res.data.coupon) {
             applyCoupon(res.data.coupon);
             toast.success('Coupon applied!');
             setCouponInput('');
             setIsApplying(false);
             return;
          }
        } catch(e) {
          toast.error('Invalid or expired coupon');
          setIsApplying(false);
          return;
        }
      }

      if (coupon) {
        if (!coupon.is_active) {
          toast.error('Coupon is inactive');
          setIsApplying(false);
          return;
        }
        if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
          toast.error('Coupon has expired');
          setIsApplying(false);
          return;
        }
        if (coupon.min_order_amount && subtotal < coupon.min_order_amount) {
          toast.error(`Minimum order amount is ₹${coupon.min_order_amount}`);
          setIsApplying(false);
          return;
        }
        
        applyCoupon(coupon);
        toast.success('Coupon applied!');
        setCouponInput('');
      }
    } catch (err) {
      toast.error('Failed to apply coupon');
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <>
      {/* Backdrop */}
      <AnimatePresence>
        {isCartOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
            onClick={closeCart}
          />
        )}
      </AnimatePresence>

      {/* Drawer */}
      <AnimatePresence>
        {isCartOpen && (
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: '0%' }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 350 }}
            className="fixed right-0 top-0 bottom-0 z-50 w-full sm:w-[420px] bg-[#0f0f0f] border-l border-white/10 flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-white/10">
              <div>
                <h2 className="font-heading text-xl font-bold">Your Cart</h2>
                <p className="text-white/40 text-xs mt-0.5">{items.length} item{items.length !== 1 ? 's' : ''}</p>
              </div>
              <button onClick={closeCart} className="p-2 text-white/50 hover:text-white rounded-lg hover:bg-white/5 transition-colors">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Items */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              {items.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
                  <div className="text-6xl">🛍️</div>
                  <p className="text-white/40 text-sm">Your cart is empty</p>
                  <button
                    onClick={closeCart}
                    className="text-neon text-sm hover:underline"
                  >
                    Continue Shopping →
                  </button>
                </div>
              ) : (
                <>
                  {items.map((item) => (
                    <motion.div
                      key={`${item._id}-${item.selectedSize}-${item.selectedColor}`}
                      layout
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      className="flex gap-4 glass rounded-xl p-3"
                    >
                      {/* Image */}
                      <div className="relative w-20 h-24 rounded-lg overflow-hidden flex-shrink-0 bg-[#1a1a1a]">
                        {item.images?.[0]?.url ? (
                          <Image src={item.images[0].url} alt={item.name} fill className="object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white/20 text-xs">No img</div>
                        )}
                      </div>

                      {/* Details */}
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-white text-sm leading-tight line-clamp-2 mb-1">{item.name}</p>
                        <div className="flex gap-2 text-xs text-white/40 mb-2">
                          {item.selectedSize && <span>{item.selectedSize}</span>}
                          {item.selectedColor && <span>• {item.selectedColor}</span>}
                        </div>

                        <div className="flex items-center justify-between">
                          {/* Qty controls */}
                          <div className="flex items-center gap-2 glass rounded-full">
                            <button
                              onClick={() => updateQty(item._id, item.selectedSize, item.selectedColor, item.qty - 1)}
                              className="w-7 h-7 flex items-center justify-center text-white/60 hover:text-white"
                            >
                              −
                            </button>
                            <span className="text-sm w-4 text-center">{item.qty}</span>
                            <button
                              onClick={() => updateQty(item._id, item.selectedSize, item.selectedColor, item.qty + 1)}
                              className="w-7 h-7 flex items-center justify-center text-white/60 hover:text-white"
                            >
                              +
                            </button>
                          </div>

                          {/* Price */}
                          <span className="font-semibold text-white">₹{((item.salePrice || item.price) * item.qty).toLocaleString()}</span>

                          {/* Remove */}
                          <button
                            onClick={() => removeFromCart(item._id, item.selectedSize, item.selectedColor)}
                            className="text-white/30 hover:text-red-400 transition-colors"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </>
              )}
            </div>

            {/* Footer / Checkout */}
            {items.length > 0 && (
              <div className="px-6 py-5 border-t border-white/10 space-y-4">
                {/* Subtotal */}
                <div className="flex justify-between items-center text-sm">
                  <span className="text-white/60">Subtotal</span>
                  <span className="font-semibold">₹{subtotal.toLocaleString()}</span>
                </div>
                
                {/* Coupon Section */}
                {!appliedCoupon ? (
                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      placeholder="Enter coupon code" 
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-neon uppercase"
                    />
                    <button 
                      onClick={handleApplyCoupon}
                      disabled={isApplying || !couponInput.trim()}
                      className="px-4 py-2 bg-neon/10 text-neon rounded-lg text-sm font-semibold hover:bg-neon/20 transition-colors disabled:opacity-50"
                    >
                      {isApplying ? '...' : 'APPLY'}
                    </button>
                  </div>
                ) : (
                  <div className="flex justify-between items-center text-sm p-3 bg-neon/5 border border-neon/20 rounded-lg">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-neon font-semibold">✓ {appliedCoupon.code}</span>
                        <button onClick={removeCoupon} className="text-white/40 hover:text-red-400 text-xs underline">Remove</button>
                      </div>
                      <p className="text-xs text-neon/70 mt-0.5">Discount applied</p>
                    </div>
                    <span className="font-semibold text-neon">-₹{discount.toLocaleString()}</span>
                  </div>
                )}
                
                {/* Total */}
                <div className="flex justify-between items-center pt-2 border-t border-white/10">
                  <span className="text-white font-bold">Total</span>
                  <span className="font-bold text-xl text-neon">₹{finalTotal.toLocaleString()}</span>
                </div>
                
                {finalTotal < 999 && (
                  <p className="text-xs text-neon">Add ₹{(999 - finalTotal).toLocaleString()} more for free shipping!</p>
                )}

                <button
                  onClick={() => {
                    const number = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '917975213690';
                    let text = `*New Order from ALONA LABEL*%0A%0A`;
                    items.forEach(item => {
                      text += `• ${item.qty}x ${item.name} `;
                      if (item.selectedSize) text += `(Size: ${item.selectedSize}) `;
                      if (item.selectedColor) text += `(Color: ${item.selectedColor}) `;
                      text += `- ₹${((item.salePrice || item.price) * item.qty).toLocaleString()}%0A`;
                    });
                    
                    text += `%0A*Subtotal:* ₹${subtotal.toLocaleString()}%0A`;
                    
                    if (appliedCoupon) {
                      text += `*Coupon applied:* ${appliedCoupon.code}%0A`;
                      text += `*Discount:* -₹${discount.toLocaleString()}%0A`;
                    }
                    
                    text += `*Final Total:* ₹${finalTotal.toLocaleString()}%0A%0A`;
                    text += `Please let me know how to proceed with the payment and shipping details.`;
                    
                    window.open(`https://wa.me/${number}?text=${text}`, '_blank');
                    closeCart();
                  }}
                  className="block w-full py-4 gradient-neon rounded-none text-center text-black font-bold tracking-widest hover:shadow-[0_0_25px_rgba(200,255,0,0.4)] transition-all"
                >
                  Order on WhatsApp
                </button>
                <button
                  onClick={closeCart}
                  className="block w-full py-3 text-center text-white/40 hover:text-white text-sm transition-colors"
                >
                  Continue Shopping
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

