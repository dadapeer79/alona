// ============================================
// CART DRAWER - Guest & Multi-store Cart, Geolocation Checkout & WhatsApp-First Order Flow
// ============================================
import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Link from 'next/link';
import Image from 'next/image';
import { useAuthStore, useCartStore, useUIStore } from '../../lib/store';
import { openWhatsApp } from '../../lib/whatsapp';
import toast from 'react-hot-toast';

function getItemImgUrl(item) {
  const imgs = Array.isArray(item?.images) ? item.images : [];
  const primary = imgs.find((img) => img && typeof img === 'object' && img.isPrimary) || imgs[0];
  if (!primary) return item?.image || null;
  if (typeof primary === 'string') return primary;
  return primary.url || primary.publicUrl || null;
}

function generateClientRequestId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export default function CartDrawer() {
  const { user } = useAuthStore();
  const { isCartOpen, closeCart } = useUIStore();
  const {
    items,
    storeConflict,
    getCartStores,
    replaceCartWithPending,
    dismissStoreConflict,
    removeFromCart,
    updateQty,
    clearCart,
    getSubtotal,
    appliedCoupon,
    applyCoupon,
    removeCoupon,
    getDiscountAmount,
    getFinalTotal,
  } = useCartStore();

  const cartStores = getCartStores();
  const subtotal = getSubtotal();
  const discount = getDiscountAmount();
  const itemsAfterDiscount = getFinalTotal();

  const [shippingConfig, setShippingConfig] = useState({ flatRate: 0, freeThreshold: 0 });
  const shippingCharge =
    itemsAfterDiscount > 0 && shippingConfig.freeThreshold > 0 && itemsAfterDiscount >= shippingConfig.freeThreshold
      ? 0
      : (itemsAfterDiscount > 0 ? shippingConfig.flatRate : 0);
  const grandTotal = Math.max(itemsAfterDiscount + shippingCharge, 0);

  const [couponInput, setCouponInput] = useState('');
  const [isApplying, setIsApplying] = useState(false);

  // Direct WhatsApp-First Checkout drawer mode (guest & authenticated, stateless — no DB order created)
  const [showOrderForm, setShowOrderForm] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const submitLockRef = useRef(false);
  const [preparedCheckout, setPreparedCheckout] = useState(null);
  const [showReceiptPreview, setShowReceiptPreview] = useState(false);
  const [checkoutForm, setCheckoutForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    area: '',
    line1: '',
    city: '',
    state: '',
    pincode: '',
    country: '',
    latitude: null,
    longitude: null,
    paymentMethod: 'upi',
    note: '',
  });

  // Load shipping rules for accurate pre-order summary & prefill optional user fields when available
  useEffect(() => {
    if (!isCartOpen) return;
    fetch('/api/settings/public')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setShippingConfig({
            flatRate: Math.max(Number(data.shipping_flat_rate || 0), 0),
            freeThreshold: Math.max(Number(data.free_shipping_threshold || 0), 0),
          });
        }
      })
      .catch(() => {});
  }, [isCartOpen]);

  useEffect(() => {
    if (!user) return;
    setCheckoutForm((prev) => ({
      ...prev,
      fullName: prev.fullName || user.name || user.user_metadata?.full_name || '',
      phone: prev.phone || user.phone || user.user_metadata?.phone || '',
      email: prev.email || user.email || '',
    }));
  }, [user]);

  // Clear prepared preview when bag contents change
  useEffect(() => {
    if (items.length > 0 && preparedCheckout) {
      setPreparedCheckout(null);
    }
  }, [items.length, subtotal, appliedCoupon?.code]);

  // Geolocation detection state
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [locationError, setLocationError] = useState('');
  const [pendingOverwriteAddress, setPendingOverwriteAddress] = useState(null);

  const hasManualAddressInput = Boolean(
    checkoutForm.area.trim() ||
    checkoutForm.line1.trim() ||
    checkoutForm.city.trim() ||
    checkoutForm.state.trim() ||
    checkoutForm.pincode.trim() ||
    checkoutForm.country.trim()
  );

  const applyDetectedAddress = (detected, coords, { overwriteAll = false } = {}) => {
    setCheckoutForm((prev) => ({
      ...prev,
      area: overwriteAll || !prev.area.trim() ? (detected.area || prev.area) : prev.area,
      line1: overwriteAll || !prev.line1.trim() ? (detected.street || prev.line1) : prev.line1,
      city: overwriteAll || !prev.city.trim() ? (detected.city || prev.city) : prev.city,
      state: overwriteAll || !prev.state.trim() ? (detected.state || prev.state) : prev.state,
      pincode: overwriteAll || !prev.pincode.trim() ? (detected.pincode || prev.pincode) : prev.pincode,
      country: overwriteAll || !prev.country.trim() ? (detected.country || prev.country) : prev.country,
      latitude: coords?.lat ?? prev.latitude,
      longitude: coords?.lon ?? prev.longitude,
    }));
  };

  const handleUseCurrentLocation = async () => {
    setLocationError('');
    setLocationMessage('');
    setPendingOverwriteAddress(null);

    if (typeof window === 'undefined' || !navigator?.geolocation) {
      const msg = 'Automatic location detection is not supported by your browser. Please enter your address manually.';
      setLocationError(msg);
      toast.error(msg);
      return;
    }

    setDetectingLocation(true);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;

        try {
          const { locationAPI } = await import('../../lib/api');
          const res = await locationAPI.reverseGeocode(lat, lon);
          const addr = res.data?.address || {};
          const hasUsefulFields = Boolean(addr.area || addr.street || addr.city || addr.state || addr.pincode || addr.country);

          if (!hasUsefulFields) {
            const msg = 'GPS coordinates found, but street details could not be resolved. Please fill remaining fields manually.';
            setCheckoutForm((prev) => ({ ...prev, latitude: lat, longitude: lon }));
            setLocationError(msg);
            toast.error(msg);
            return;
          }

          if (hasManualAddressInput) {
            setPendingOverwriteAddress({ addr, coords: { lat, lon } });
            setLocationMessage('Location found. Choose whether to overwrite your existing address fields or fill empty fields only.');
          } else {
            applyDetectedAddress(addr, { lat, lon }, { overwriteAll: true });
            const populatedCount = [addr.area, addr.street, addr.city, addr.state, addr.pincode, addr.country].filter(Boolean).length;
            const successMsg = `Detected location (${populatedCount} field${populatedCount === 1 ? '' : 's'} filled). Review and adjust if needed.`;
            setLocationMessage(successMsg);
            toast.success('Delivery address auto-filled from current location!');
          }
        } catch (err) {
          const msg = err?.response?.data?.error || 'Reverse-geocoding failed. Please enter your delivery address manually.';
          setCheckoutForm((prev) => ({ ...prev, latitude: lat, longitude: lon }));
          setLocationError(msg);
          toast.error(msg);
        } finally {
          setDetectingLocation(false);
        }
      },
      (geoErr) => {
        setDetectingLocation(false);
        let msg = 'Unable to retrieve your current location. Please enter your address manually.';
        if (geoErr?.code === 1) {
          msg = 'Location permission was denied. Allow browser location access or enter your address manually.';
        } else if (geoErr?.code === 2) {
          msg = 'Location is currently unavailable on your device. Please enter your address manually.';
        } else if (geoErr?.code === 3) {
          msg = 'Location request timed out. Please try again or enter your address manually.';
        }
        setLocationError(msg);
        toast.error(msg);
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 60000,
      }
    );
  };

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    setIsApplying(true);
    try {
      const { couponAPI } = await import('../../lib/api');
      const storeIds = cartStores.map((s) => s.id).filter(Boolean);
      const storeSubtotals = {};
      cartStores.forEach((s) => {
        if (s.id) storeSubtotals[s.id] = s.subtotal;
      });
      const res = await couponAPI.validate(
        couponInput.trim(),
        subtotal,
        storeIds.length === 1 ? storeIds[0] : null,
        { storeIds, storeSubtotals }
      );
      if (res.data?.success && res.data?.coupon) {
        applyCoupon(res.data.coupon);
        toast.success('Coupon applied!');
        setCouponInput('');
      } else {
        toast.error('Invalid or expired coupon');
      }
    } catch (err) {
      toast.error(err.response?.data?.error || 'Invalid or expired coupon');
    } finally {
      setIsApplying(false);
    }
  };

  const handleDirectOrder = async (e) => {
    e.preventDefault();
    if (submitLockRef.current || placingOrder) return;

    const phoneDigits = checkoutForm.phone.replace(/\D/g, '');
    const emailTrimmed = checkoutForm.email.trim();
    if (
      !checkoutForm.fullName.trim() ||
      phoneDigits.length < 10 ||
      !checkoutForm.line1.trim() ||
      !checkoutForm.city.trim() ||
      !checkoutForm.state.trim() ||
      !checkoutForm.pincode.trim()
    ) {
      toast.error('Please enter your name, valid 10-digit WhatsApp/mobile number, and complete delivery address');
      return;
    }
    if (emailTrimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      toast.error('Please enter a valid email address or leave email blank');
      return;
    }
    if (!['upi', 'cod'].includes(checkoutForm.paymentMethod)) {
      toast.error('Please select a valid payment method');
      return;
    }

    submitLockRef.current = true;
    setPlacingOrder(true);
    try {
      const { checkoutAPI } = await import('../../lib/api');
      const payload = {
        items: items.map((item) => ({
          productId: item.id || item._id,
          quantity: item.qty,
          size: item.selectedSize || undefined,
          color: item.selectedColor || undefined,
        })),
        shipping_address: {
          fullName: checkoutForm.fullName.trim(),
          phone: checkoutForm.phone.trim(),
          ...(emailTrimmed ? { email: emailTrimmed } : {}),
          ...(checkoutForm.area.trim() ? { area: checkoutForm.area.trim() } : {}),
          line1: checkoutForm.line1.trim(),
          city: checkoutForm.city.trim(),
          state: checkoutForm.state.trim(),
          pincode: checkoutForm.pincode.trim(),
          ...(checkoutForm.country.trim() ? { country: checkoutForm.country.trim() } : {}),
          ...(Number.isFinite(checkoutForm.latitude) && Number.isFinite(checkoutForm.longitude)
            ? { latitude: checkoutForm.latitude, longitude: checkoutForm.longitude }
            : {}),
        },
        payment_method: checkoutForm.paymentMethod,
        coupon_code: appliedCoupon?.code || undefined,
        customer_note: checkoutForm.note.trim() || undefined,
      };

      const res = await checkoutAPI.prepareWhatsApp(payload);
      const data = res.data || {};
      const orderRef = data.orderRef || '';
      const preparedWaUrl = data.whatsapp?.whatsappUrl || '';
      const preparedWaText = data.whatsapp?.messageText || '';

      setShowOrderForm(false);
      setShowReceiptPreview(false);

      let launch = { opened: false, popupBlocked: false };
      if (preparedWaUrl) {
        launch = await openWhatsApp({ whatsappUrl: preparedWaUrl });
      }

      setPreparedCheckout({
        orderRef,
        subtotal: data.subtotal ?? subtotal,
        discount: data.discount ?? discount,
        shippingCharge: data.shippingCharge ?? shippingCharge,
        totalAmount: data.totalAmount ?? grandTotal,
        paymentMethod: data.paymentMethod || checkoutForm.paymentMethod,
        storeBreakdown: Array.isArray(data.storeBreakdown) ? data.storeBreakdown : [],
        whatsappUrl: preparedWaUrl,
        messageText: preparedWaText,
        recipient: data.whatsapp?.recipient || '',
        popupBlocked: Boolean(launch?.popupBlocked || (!launch?.opened && preparedWaUrl)),
      });

      if (preparedWaUrl && launch?.opened) {
        toast.success(`WhatsApp order ${orderRef} ready! Press SEND inside WhatsApp to complete.`);
      } else if (preparedWaUrl) {
        toast.success(`Order ${orderRef} prepared! Click "Open / Retry WhatsApp & Send" below.`);
      } else {
        toast.error('WhatsApp recipient number is unavailable right now.');
      }
    } catch (err) {
      toast.error(err.response?.data?.error || err.response?.data?.message || 'Unable to prepare WhatsApp order');
    } finally {
      submitLockRef.current = false;
      setPlacingOrder(false);
    }
  };

  return (
    <>
      {/* Single-Store Conflict Confirmation Modal */}
      <AnimatePresence>
        {storeConflict && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
            onClick={dismissStoreConflict}
          >
            <motion.div
              initial={{ scale: 0.94, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.94, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md glass-dark rounded-2xl border border-white/15 p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-widest text-neon font-semibold">Single-Store Bag Policy</p>
                  <h3 className="font-heading text-2xl text-white mt-1">Switch store cart?</h3>
                </div>
                <button
                  type="button"
                  onClick={dismissStoreConflict}
                  className="text-white/40 hover:text-white p-1"
                >
                  ✕
                </button>
              </div>
              <p className="text-sm text-white/70 leading-relaxed">
                Your bag currently has items from <span className="text-white font-semibold">{storeConflict.currentStore?.name}</span>.
                Orders are placed one verified store at a time. Replace your current bag to add from{' '}
                <span className="text-neon font-semibold">{storeConflict.incomingStore?.name}</span>?
              </p>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={dismissStoreConflict}
                  className="py-3 rounded-xl border border-white/15 text-sm text-white/80 hover:bg-white/5 transition-colors"
                >
                  Keep Current Bag
                </button>
                <button
                  type="button"
                  onClick={replaceCartWithPending}
                  className="py-3 rounded-xl gradient-neon text-black font-bold text-sm hover:shadow-[0_0_20px_rgba(200,255,0,0.3)] transition-all"
                >
                  Switch Store
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
            className="fixed right-0 top-0 bottom-0 z-50 w-full sm:w-[440px] bg-[#0f0f0f] border-l border-white/10 flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-white/10">
              <div>
                <h2 className="font-heading text-xl font-bold">Your Bag</h2>
                <p className="text-white/40 text-xs mt-0.5">{items.length} item{items.length !== 1 ? 's' : ''}</p>
              </div>
              <div className="flex items-center gap-2">
                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={clearCart}
                    className="text-[11px] text-white/40 hover:text-red-400 px-2 py-1 rounded border border-white/10"
                  >
                    Clear
                  </button>
                )}
                <button onClick={closeCart} className="p-2 text-white/50 hover:text-white rounded-lg hover:bg-white/5 transition-colors">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Active Store Strip */}
            {items.length > 0 && cartStores.length > 0 && (
              <div className="px-6 py-2.5 bg-white/[0.03] border-b border-white/10 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                  <span className="text-white/40">{cartStores.length > 1 ? 'Stores:' : 'Store:'}</span>
                  {cartStores.map((st, idx) => (
                    <span key={st.id || st.name} className="inline-flex items-center gap-1 min-w-0">
                      {idx > 0 && <span className="text-white/30">•</span>}
                      {st.slug ? (
                        <Link
                          href={`/stores/${st.slug}`}
                          onClick={closeCart}
                          className="text-neon font-semibold truncate hover:underline"
                        >
                          {st.name}
                        </Link>
                      ) : (
                        <span className="text-neon font-semibold truncate">{st.name}</span>
                      )}
                    </span>
                  ))}
                </div>
                <span className="text-[10px] text-white/40 uppercase tracking-wider flex-shrink-0">
                  {cartStores.length > 1 ? `${cartStores.length} Stores` : 'Direct Checkout'}
                </span>
              </div>
            )}

            {/* Items or Direct Checkout Form */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              {preparedCheckout ? (
                <div className="space-y-4 py-2">
                  <div className="glass rounded-2xl p-5 border border-neon/35 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] uppercase tracking-widest text-neon font-bold">
                          Send on WhatsApp to Confirm
                        </p>
                        <h3 className="font-heading text-2xl text-white mt-1">
                          {preparedCheckout.orderRef || 'Order Ready'}
                        </h3>
                      </div>
                      <span className="text-xs px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 font-semibold">
                        Awaiting Send
                      </span>
                    </div>

                    <p className="text-xs text-white/75 leading-relaxed">
                      Total: <strong>₹{Number(preparedCheckout.totalAmount || 0).toLocaleString('en-IN')}</strong> ({preparedCheckout.paymentMethod?.toUpperCase()}). Open WhatsApp, review your prepared message, and press <strong>SEND</strong>. Your order is processed and confirmed only after you send this message on WhatsApp and our team verifies availability.
                    </p>

                    {preparedCheckout.popupBlocked && preparedCheckout.whatsappUrl && (
                      <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg p-2.5">
                        If WhatsApp did not open automatically, click the button below to launch WhatsApp with your full order message ready.
                      </p>
                    )}

                    <div className="space-y-2 pt-1">
                      {preparedCheckout.whatsappUrl && (
                        <a
                          href={preparedCheckout.whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block w-full py-3.5 gradient-neon text-center text-black font-bold text-xs tracking-widest uppercase rounded-xl hover:shadow-[0_0_25px_rgba(200,255,0,0.4)] transition-all"
                        >
                          {preparedCheckout.popupBlocked ? 'Retry / Open WhatsApp & Send ↗' : 'Open / Retry WhatsApp & Send ↗'}
                        </a>
                      )}

                      {preparedCheckout.messageText && (
                        <button
                          type="button"
                          onClick={() => setShowReceiptPreview((v) => !v)}
                          className="block w-full py-2 text-center text-[11px] text-white/60 hover:text-white"
                        >
                          {showReceiptPreview ? 'Hide Prepared WhatsApp Message' : 'Preview Prepared WhatsApp Message'}
                        </button>
                      )}
                    </div>

                    {showReceiptPreview && preparedCheckout.messageText && (
                      <pre className="whitespace-pre-wrap font-sans text-[11px] text-white/75 bg-black/50 border border-white/10 rounded-xl p-3 max-h-52 overflow-y-auto">
                        {preparedCheckout.messageText}
                      </pre>
                    )}
                  </div>

                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        clearCart();
                        setPreparedCheckout(null);
                        setShowOrderForm(false);
                        closeCart();
                      }}
                      className="block w-full py-3 glass border border-white/15 hover:border-neon/40 rounded-xl text-center text-xs font-bold uppercase tracking-widest text-neon"
                    >
                      Clear Bag &amp; Done
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPreparedCheckout(null);
                        setShowOrderForm(true);
                      }}
                      className="block w-full py-2 text-center text-xs text-white/50 hover:text-white"
                    >
                      ← Back to Edit Details
                    </button>
                  </div>
                </div>
              ) : items.length === 0 ? (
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
              ) : showOrderForm ? (
                <form id="direct-checkout-form" onSubmit={handleDirectOrder} className="space-y-3">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <h3 className="font-heading text-xl text-white">Guest &amp; Member Checkout</h3>
                      <p className="text-[11px] text-white/45">No sign-in needed — order confirms directly on WhatsApp.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowOrderForm(false)}
                      className="text-xs text-neon hover:underline"
                    >
                      ← Back to Bag
                    </button>
                  </div>

                  {/* Automatic Location Detection Button */}
                  <div className="glass rounded-xl p-3 border border-white/10 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-white/60">Auto-fill delivery address from GPS</span>
                      <button
                        type="button"
                        onClick={handleUseCurrentLocation}
                        disabled={detectingLocation}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neon/15 border border-neon/40 text-neon text-xs font-semibold hover:bg-neon/25 transition-all disabled:opacity-50"
                      >
                        <svg className={`w-3.5 h-3.5 ${detectingLocation ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 2v2m0 16v2m10-10h-2M4 12H2m15.364-6.364l-1.414 1.414M8.05 15.95l-1.414 1.414M17.364 17.364l-1.414-1.414M8.05 8.05L6.636 6.636M12 8a4 4 0 100 8 4 4 0 000-8z" />
                        </svg>
                        {detectingLocation ? 'Detecting Location...' : 'Use My Current Location'}
                      </button>
                    </div>

                    {locationMessage && (
                      <p className="text-[11px] text-emerald-300 leading-snug">{locationMessage}</p>
                    )}
                    {locationError && (
                      <p className="text-[11px] text-amber-300 leading-snug">{locationError}</p>
                    )}

                    {pendingOverwriteAddress && (
                      <div className="p-2.5 rounded-lg bg-black/50 border border-neon/30 space-y-2">
                        <p className="text-[11px] text-white/80">
                          You already entered some address details. How should we apply the detected address?
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              applyDetectedAddress(pendingOverwriteAddress.addr, pendingOverwriteAddress.coords, { overwriteAll: true });
                              setPendingOverwriteAddress(null);
                              setLocationMessage('Replaced address fields with your detected location.');
                            }}
                            className="px-2.5 py-1 rounded bg-neon text-black text-[11px] font-bold"
                          >
                            Replace All Fields
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              applyDetectedAddress(pendingOverwriteAddress.addr, pendingOverwriteAddress.coords, { overwriteAll: false });
                              setPendingOverwriteAddress(null);
                              setLocationMessage('Filled only blank address fields; kept your typed details.');
                            }}
                            className="px-2.5 py-1 rounded border border-white/20 text-white text-[11px]"
                          >
                            Fill Empty Only
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingOverwriteAddress(null)}
                            className="px-2 py-1 text-[11px] text-white/50 hover:text-white"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    placeholder="Full Name *"
                    value={checkoutForm.fullName}
                    onChange={(e) => setCheckoutForm(f => ({ ...f, fullName: e.target.value }))}
                    className="input-alona text-sm w-full"
                    required
                  />
                  <input
                    type="tel"
                    placeholder="WhatsApp / Mobile Number (10 digits) *"
                    value={checkoutForm.phone}
                    onChange={(e) => setCheckoutForm(f => ({ ...f, phone: e.target.value }))}
                    className="input-alona text-sm w-full"
                    required
                  />
                  <input
                    type="email"
                    placeholder="Email (optional)"
                    value={checkoutForm.email}
                    onChange={(e) => setCheckoutForm(f => ({ ...f, email: e.target.value }))}
                    className="input-alona text-sm w-full"
                  />
                  <input
                    type="text"
                    placeholder="Area / Locality (auto-filled or manual)"
                    value={checkoutForm.area}
                    onChange={(e) => setCheckoutForm(f => ({ ...f, area: e.target.value }))}
                    className="input-alona text-sm w-full"
                  />
                  <input
                    type="text"
                    placeholder="Street / Building / House No. *"
                    value={checkoutForm.line1}
                    onChange={(e) => setCheckoutForm(f => ({ ...f, line1: e.target.value }))}
                    className="input-alona text-sm w-full"
                    required
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="City *"
                      value={checkoutForm.city}
                      onChange={(e) => setCheckoutForm(f => ({ ...f, city: e.target.value }))}
                      className="input-alona text-sm w-full"
                      required
                    />
                    <input
                      type="text"
                      placeholder="State *"
                      value={checkoutForm.state}
                      onChange={(e) => setCheckoutForm(f => ({ ...f, state: e.target.value }))}
                      className="input-alona text-sm w-full"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="PIN / Postal Code *"
                      value={checkoutForm.pincode}
                      onChange={(e) => setCheckoutForm(f => ({ ...f, pincode: e.target.value }))}
                      className="input-alona text-sm w-full"
                      required
                    />
                    <input
                      type="text"
                      placeholder="Country"
                      value={checkoutForm.country}
                      onChange={(e) => setCheckoutForm(f => ({ ...f, country: e.target.value }))}
                      className="input-alona text-sm w-full"
                    />
                  </div>
                  <select
                    value={checkoutForm.paymentMethod}
                    onChange={(e) => setCheckoutForm(f => ({ ...f, paymentMethod: e.target.value }))}
                    className="input-alona text-sm w-full"
                  >
                    <option value="upi">UPI / QR</option>
                    <option value="cod">Cash on Delivery</option>
                  </select>
                  <textarea
                    rows={2}
                    placeholder="Order note (optional)"
                    value={checkoutForm.note}
                    onChange={(e) => setCheckoutForm(f => ({ ...f, note: e.target.value }))}
                    className="input-alona text-sm w-full"
                  />

                  {cartStores.length > 1 && (
                    <div className="glass rounded-xl p-3 border border-white/10 space-y-1.5 text-xs">
                      <p className="text-[11px] uppercase tracking-wider text-neon font-semibold">
                        Multi-Store Order Summary ({cartStores.length} Stores)
                      </p>
                      {cartStores.map((st) => (
                        <div key={st.id || st.name} className="flex justify-between text-white/75">
                          <span className="truncate pr-2">{st.name} ({st.itemCount} item{st.itemCount === 1 ? '' : 's'})</span>
                          <span className="font-semibold text-white">₹{st.subtotal.toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </form>
              ) : (
                items.map((item) => {
                  const iid = item.id || item._id;
                  const imgSrc = getItemImgUrl(item);
                  const unitPrice = item.sale_price ?? item.salePrice ?? item.price ?? 0;

                  return (
                    <motion.div
                      key={`${iid}-${item.selectedSize}-${item.selectedColor}`}
                      layout
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      className="flex gap-4 glass rounded-xl p-3"
                    >
                      {/* Image */}
                      <div className="relative w-20 h-24 rounded-lg overflow-hidden flex-shrink-0 bg-[#1a1a1a]">
                        {imgSrc ? (
                          <Image src={imgSrc} alt={item.name} fill className="object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white/20 text-xs">No img</div>
                        )}
                      </div>

                      {/* Details */}
                      <div className="flex-1 min-w-0">
                        <p className="text-[10px] uppercase tracking-wider text-neon/80 font-semibold truncate mb-0.5">
                          {item.store?.name || 'Marketplace Store'}
                        </p>
                        <p className="font-medium text-white text-sm leading-tight line-clamp-2 mb-1">{item.name}</p>
                        <div className="flex gap-2 text-xs text-white/40 mb-2">
                          {item.selectedSize && <span>{item.selectedSize}</span>}
                          {item.selectedColor && <span>• {item.selectedColor}</span>}
                        </div>

                        <div className="flex items-center justify-between">
                          {/* Qty controls */}
                          <div className="flex items-center gap-2 glass rounded-full">
                            <button
                              onClick={() => updateQty(iid, item.selectedSize, item.selectedColor, item.qty - 1)}
                              className="w-7 h-7 flex items-center justify-center text-white/60 hover:text-white"
                            >
                              −
                            </button>
                            <span className="text-sm w-4 text-center">{item.qty}</span>
                            <button
                              onClick={() => updateQty(iid, item.selectedSize, item.selectedColor, item.qty + 1)}
                              className="w-7 h-7 flex items-center justify-center text-white/60 hover:text-white"
                            >
                              +
                            </button>
                          </div>

                          {/* Price */}
                          <span className="font-semibold text-white">₹{(unitPrice * item.qty).toLocaleString()}</span>

                          {/* Remove */}
                          <button
                            onClick={() => removeFromCart(iid, item.selectedSize, item.selectedColor)}
                            className="text-white/30 hover:text-red-400 transition-colors"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })
              )}
            </div>

            {/* Footer / Checkout */}
            {!preparedCheckout && items.length > 0 && (
              <div className="px-6 py-5 border-t border-white/10 space-y-3">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-white/60">Subtotal</span>
                  <span className="font-semibold">₹{subtotal.toLocaleString()}</span>
                </div>
                {shippingCharge > 0 && (
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-white/60">Delivery Charge</span>
                    <span className="font-semibold">₹{shippingCharge.toLocaleString()}</span>
                  </div>
                )}

                {/* Coupon Section */}
                {!appliedCoupon ? (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Enter store coupon code"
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
                  <span className="font-bold text-xl text-neon">₹{grandTotal.toLocaleString()}</span>
                </div>

                {showOrderForm ? (
                  <button
                    key="submit-order-btn"
                    type="submit"
                    form="direct-checkout-form"
                    disabled={placingOrder}
                    className="block w-full py-3.5 gradient-neon text-center text-black font-bold tracking-widest hover:shadow-[0_0_25px_rgba(200,255,0,0.4)] transition-all disabled:opacity-50"
                  >
                    {placingOrder ? 'PREPARING WHATSAPP ORDER...' : 'CONFIRM & PLACE ORDER'}
                  </button>
                ) : (
                  <button
                    key="open-checkout-btn"
                    type="button"
                    onClick={() => {
                      setPreparedCheckout(null);
                      setShowOrderForm(true);
                    }}
                    className="block w-full py-3.5 gradient-neon text-center text-black text-xs font-bold tracking-widest uppercase hover:shadow-[0_0_25px_rgba(200,255,0,0.4)] transition-all"
                  >
                    Checkout Now
                  </button>
                )}

                <button
                  onClick={closeCart}
                  className="block w-full py-2 text-center text-white/40 hover:text-white text-xs transition-colors"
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
