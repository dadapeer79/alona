// ============================================
// PRODUCT DETAIL PAGE - [slug].js
// ============================================
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { motion, AnimatePresence } from 'framer-motion';
import { NextSeo } from 'next-seo';
import { useCartStore, useWishlistStore, useAuthStore } from '../../lib/store';
import { reviewAPI, enquiryAPI } from '../../lib/api';
import { openWhatsApp } from '../../lib/whatsapp';
import toast from 'react-hot-toast';

const ProductViewer3D = dynamic(() => import('../../components/3d/ProductViewer3D'), { ssr: false });

function StarRating({ rating, setRating, editable = false }) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map(i => (
        <button
          type="button"
          key={i}
          onClick={() => editable && setRating(i)}
          className={`transition-transform ${editable ? 'hover:scale-110 cursor-pointer' : 'cursor-default'}`}
        >
          <svg className={`w-5 h-5 ${i <= rating ? 'fill-neon stroke-neon' : 'fill-transparent stroke-white/30'}`} viewBox="0 0 24 24">
            <path strokeWidth={1.5} d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
          </svg>
        </button>
      ))}
    </div>
  );
}

export default function ProductPage({ product, relatedProducts }) {
  const router = useRouter();
  const { user } = useAuthStore();
  const addToCart = useCartStore(s => s.addToCart);
  const { toggle: toggleWishlist, isWishlisted } = useWishlistStore();

  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState('details'); // 'details' | '3d' | 'reviews'
  const [reviews, setReviews] = useState([]);
  const [myReview, setMyReview] = useState(null);
  const [editingMyReview, setEditingMyReview] = useState(false);
  const [reviewForm, setReviewForm] = useState({ rating: 5, title: '', comment: '', authorName: '' });
  const [submitingReview, setSubmitingReview] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const [buyNowPromo, setBuyNowPromo] = useState('');
  const [buyNowDiscount, setBuyNowDiscount] = useState({ code: '', amount: 0, isValid: false });
  const [validatingPromo, setValidatingPromo] = useState(false);

  // Product Enquiry modal state
  const [productEnquiryOpen, setProductEnquiryOpen] = useState(false);
  const [productEnquiryChannel, setProductEnquiryChannel] = useState('web');
  const [submittingProductEnquiry, setSubmittingProductEnquiry] = useState(false);
  const [savedEnquiryWa, setSavedEnquiryWa] = useState(null);
  const [productEnquiryForm, setProductEnquiryForm] = useState({
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    message: '',
  });

  const productId = product?.id || product?._id;
  const reviewCount = reviews.length || product?.numReviews || product?.num_reviews || 0;
  const averageRating = useMemo(() => {
    if (reviews.length > 0) {
      const total = reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0);
      return total / reviews.length;
    }
    return Number(product?.rating || 0);
  }, [reviews, product?.rating]);

  const fetchReviews = async () => {
    if (!productId) return;
    try {
      const res = await reviewAPI.getByProduct(productId);
      setReviews(res.data?.reviews || []);
      setMyReview(res.data?.myReview || null);
    } catch {
      setReviews([]);
      setMyReview(null);
    }
  };

  useEffect(() => {
    setSelectedImage(0);
    setSelectedSize('');
    setSelectedColor('');
    setEditingMyReview(false);
    fetchReviews();
  }, [productId, user?.id]);

  useEffect(() => {
    if (!router.isReady) return;
    if (router.query.tab === 'reviews') {
      setActiveTab('reviews');
      if (typeof document !== 'undefined') {
        setTimeout(() => {
          document.getElementById('product-reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 100);
      }
    }
  }, [router.isReady, router.query.tab]);

  if (!product) return (
    <div className="min-h-screen flex items-center justify-center flex-col gap-4">
      <p className="text-white/50">Product not found or currently unavailable.</p>
      <Link href="/shop" className="text-neon text-sm hover:underline">Back to Marketplace →</Link>
    </div>
  );

  const price = product.salePrice || product.price || 0;
  const discount = product.salePrice ? Math.round((1 - product.salePrice / product.price) * 100) : 0;
  const images = Array.from(
    new Set(
      (Array.isArray(product.images) ? product.images : [])
        .map((img) => (typeof img === 'string' ? img : img?.url || img?.publicUrl || ''))
        .map((u) => String(u || '').trim())
        .filter((u) => u && !/^(blob:|data:)/i.test(u))
    )
  );
  const safeSelectedIndex = selectedImage >= 0 && selectedImage < images.length ? selectedImage : 0;
  const activeImage = images[safeSelectedIndex] || images[0] || '';
  const normalizedSizes = (product.sizes?.length ? product.sizes : product.size_stock || [])
    .map((s) => (typeof s === 'string' ? s : s?.size))
    .filter(Boolean);
  const normalizedColors = (product.colors || [])
    .map((c) => (typeof c === 'string' ? c : c?.name))
    .filter(Boolean);

  const handleAddToCart = () => {
    if (!selectedSize && normalizedSizes.length > 0) {
      toast.error('Please select a size');
      return;
    }
    addToCart(product, selectedSize, selectedColor, quantity);
  };

  const handleApplyPromo = async () => {
    if (!buyNowPromo.trim()) return;
    setValidatingPromo(true);
    try {
      const subtotal = price * quantity;
      const { couponAPI } = await import('../../lib/api');
      const res = await couponAPI.validate(buyNowPromo.trim(), subtotal, product.store_id || product.store?.id);
      if (res.data?.success && res.data?.coupon) {
        setBuyNowDiscount({
          code: res.data.coupon.code,
          amount: Number(res.data.discount || 0),
          isValid: true,
        });
        toast.success('Promo code applied!');
      } else {
        toast.error('Invalid or expired promo code');
        setBuyNowDiscount({ code: '', amount: 0, isValid: false });
      }
    } catch (err) {
      toast.error(err.response?.data?.error || 'Invalid or expired promo code');
      setBuyNowDiscount({ code: '', amount: 0, isValid: false });
    }
    setValidatingPromo(false);
  };

  const handleBuyNow = () => {
    if (!selectedSize && normalizedSizes.length > 0) {
      toast.error('Please select a size');
      return;
    }
    const subtotal = price * quantity;
    const discountPart = buyNowDiscount.isValid && buyNowDiscount.amount > 0
      ? ` with promo ${buyNowDiscount.code} (-₹${buyNowDiscount.amount})`
      : '';
    setProductEnquiryChannel('whatsapp');
    setProductEnquiryForm((f) => ({
      ...f,
      message: f.message || `Buy Now request for ${quantity}x ${product.name}${selectedSize ? ` (Size: ${selectedSize})` : ''}${selectedColor ? ` (Color: ${selectedColor})` : ''} — Est. ₹${subtotal}${discountPart}.`,
    }));
    setProductEnquiryOpen(true);
  };

  const reviewReturnPath = `/product/${encodeURIComponent(product.slug || productId)}?tab=reviews`;

  const handleWriteReviewClick = () => {
    if (!user) {
      router.push(`/login?redirect=${encodeURIComponent(reviewReturnPath)}`);
      return;
    }
    setActiveTab('reviews');
    if (myReview) {
      setReviewForm({
        rating: Number(myReview.rating) || 5,
        title: myReview.title || '',
        comment: myReview.comment || '',
        authorName: '',
      });
      setEditingMyReview(true);
    }
    if (typeof document !== 'undefined') {
      setTimeout(() => {
        document.getElementById('product-reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const startEditingReview = (existing) => {
    if (!existing) return;
    setReviewForm({
      rating: Number(existing.rating) || 5,
      title: existing.title || '',
      comment: existing.comment || '',
      authorName: '',
    });
    setEditingMyReview(true);
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!user) {
      toast.error('Please sign in to write a review');
      router.push(`/login?redirect=${encodeURIComponent(reviewReturnPath)}`);
      return;
    }

    setSubmitingReview(true);
    try {
      const payload = {
        productId,
        rating: Number(reviewForm.rating) || 5,
        title: reviewForm.title?.trim() || '',
        comment: reviewForm.comment?.trim() || '',
      };

      const res = myReview
        ? await reviewAPI.update({ id: myReview.id, ...payload })
        : await reviewAPI.create(payload);

      if (res.data?.review) {
        setMyReview(res.data.review);
      }
      setEditingMyReview(false);
      setReviewForm({ rating: 5, title: '', comment: '', authorName: '' });
      toast.success(
        res.data?.message ||
        (myReview ? 'Your review has been updated for admin approval.' : 'Thank you! Your review has been submitted for admin approval.')
      );
      fetchReviews();
    } catch (err) {
      const status = err.response?.status;
      if (status === 401) {
        toast.error('Please sign in to submit your review');
        router.push(`/login?redirect=${encodeURIComponent(reviewReturnPath)}`);
      } else if (status === 409 && err.response?.data?.existingReview) {
        const existing = err.response.data.existingReview;
        setMyReview(existing);
        startEditingReview(existing);
        toast('You already reviewed this product — loaded your existing review to edit.');
      } else {
        toast.error(err.response?.data?.error || err.message || 'Failed to submit review');
      }
    }
    setSubmitingReview(false);
  };

  const handleSubmitProductEnquiry = async (e) => {
    e.preventDefault();
    if (!productId) return;
    setSubmittingProductEnquiry(true);
    try {
      const res = await enquiryAPI.submit({
        store_id: product.store?.id || product.store_id || undefined,
        product_id: productId,
        enquiry_type: 'retail',
        customer_name: productEnquiryForm.customer_name,
        customer_phone: productEnquiryForm.customer_phone,
        customer_email: productEnquiryForm.customer_email || undefined,
        quantity,
        specifications: {
          item_title: product.name,
          size: selectedSize || undefined,
          color: selectedColor || undefined,
          unit_price: price,
          promo_code: buyNowDiscount.isValid ? buyNowDiscount.code : undefined,
        },
        message: productEnquiryForm.message || `Product enquiry for ${product.name}`,
        channel: productEnquiryChannel,
      });
      const preparedUrl = res.data?.whatsapp?.whatsappUrl || '';
      const ref = res.data?.enquiry?.enquiry_ref || 'saved';
      setSavedEnquiryWa({ ref, whatsappUrl: preparedUrl });
      if (preparedUrl) {
        const launch = await openWhatsApp({ whatsappUrl: preparedUrl });
        if (launch?.opened) {
          toast.success(`Request ${ref} saved! Please press SEND in WhatsApp.`);
        } else {
          toast.success(`Request ${ref} saved! Use Open WhatsApp below to send.`);
        }
      } else {
        toast.success(`Request ${ref} saved!`);
      }
      setProductEnquiryChannel('web');
      setProductEnquiryForm({ customer_name: '', customer_phone: '', customer_email: '', message: '' });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not submit product enquiry');
    } finally {
      setSubmittingProductEnquiry(false);
    }
  };

  return (
    <>
      <NextSeo
        title={`${product.name} - ${product.store?.name || 'ALONA LABEL'}`}
        description={product.shortDescription || product.description}
        openGraph={images[0] ? { images: [{ url: images[0] }] } : undefined}
      />

      <div className="pt-24 min-h-screen">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
          {/* Breadcrumb */}
          <div className="flex items-center gap-2 text-xs text-white/30 mb-8">
            <Link href="/" className="hover:text-white">Home</Link>
            <span>/</span>
            <Link href="/shop" className="hover:text-white">Shop</Link>
            <span>/</span>
            <Link href={`/shop?collection=${product.collection || 'tops'}`} className="hover:text-white capitalize">{product.collection || product.category}</Link>
            <span>/</span>
            <span className="text-white/60">{product.name}</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16">

            {/* Left: Images */}
            <div>
              {/* Tab: Images / 3D */}
              <div className="flex gap-4 mb-4">
                <button
                  onClick={() => setActiveTab('images')}
                  className={`text-xs tracking-wider uppercase transition-colors ${activeTab !== '3d' ? 'text-neon border-b border-neon pb-1' : 'text-white/40 hover:text-white'}`}
                >
                  Photos
                </button>
                {product.model3dUrl && (
                  <button
                    onClick={() => setActiveTab('3d')}
                    className={`text-xs tracking-wider uppercase transition-colors ${activeTab === '3d' ? 'text-neon border-b border-neon pb-1' : 'text-white/40 hover:text-white'}`}
                  >
                    360° View
                  </button>
                )}
              </div>

              {activeTab === '3d' && product.model3dUrl ? (
                <ProductViewer3D modelUrl={product.model3dUrl} productName={product.name} images={images} />
              ) : (
                <>
                  {/* Main Image */}
                  <div
                    className="relative aspect-square rounded-2xl overflow-hidden bg-[#111] cursor-zoom-in"
                    onClick={() => setIsZoomed(true)}
                  >
                    {activeImage ? (
                      <Image
                        src={activeImage}
                        alt={product.name}
                        fill
                        className="object-contain"
                        priority
                        sizes="(max-width: 1024px) 100vw, 50vw"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-white/10 text-2xl">No Image</div>
                    )}

                    {/* Badges */}
                    <div className="absolute top-4 left-4 flex flex-col gap-2">
                      {product.isNewArrival && <span className="badge-new text-white text-xs px-3 py-1 rounded-full font-semibold">NEW</span>}
                      {product.isOnSale && <span className="badge-sale text-white text-xs px-3 py-1 rounded-full font-semibold">SALE -{discount}%</span>}
                      {product.isTrending && <span className="badge-trending text-white text-xs px-3 py-1 rounded-full font-semibold">🔥 HOT</span>}
                    </div>

                    {/* Image counter + Zoom hint */}
                    {images.length > 1 && (
                      <div className="absolute bottom-4 left-4 glass rounded-full px-3 py-1 text-xs text-white/70">
                        {safeSelectedIndex + 1} / {images.length}
                      </div>
                    )}
                    {activeImage && (
                      <div className="absolute bottom-4 right-4 glass rounded-full px-3 py-1 text-xs text-white/40">
                        Click to zoom
                      </div>
                    )}
                  </div>

                  {/* Thumbnails */}
                  {images.length > 1 && (
                    <div className="flex gap-3 mt-4 overflow-x-auto pb-2" role="tablist" aria-label="Product gallery thumbnails">
                      {images.map((img, i) => (
                        <button
                          key={`${img}-${i}`}
                          type="button"
                          onClick={() => setSelectedImage(i)}
                          aria-label={`View photo ${i + 1} of ${images.length}`}
                          aria-pressed={i === safeSelectedIndex}
                          className={`relative w-20 h-24 rounded-xl overflow-hidden flex-shrink-0 transition-all ${i === safeSelectedIndex ? 'ring-2 ring-neon' : 'ring-1 ring-white/10 opacity-60 hover:opacity-100'
                            }`}
                        >
                          <Image src={img} alt={`${product.name} view ${i + 1}`} fill className="object-cover" sizes="80px" />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Right: Product Info */}
            <div className="space-y-6">
              {/* Category & Verified Store */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-neon text-xs tracking-[0.3em] uppercase">{product.subCategory || product.category}</p>
                {product.store && (
                  <Link
                    href={`/stores/${product.store.slug}`}
                    className={`inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full border transition-colors ${product.store.is_alona_official
                      ? 'bg-neon/15 border-neon/40 text-neon hover:bg-neon/25 font-semibold'
                      : 'bg-white/5 border-white/15 text-white/80 hover:border-neon/40 hover:text-neon'
                      }`}
                  >
                    <span>{product.store.is_alona_official ? '★' : '✓'}</span>
                    <span>Sold by {product.store.name}</span>
                  </Link>
                )}
              </div>

              {/* Name */}
              <h1 className="font-heading text-4xl font-bold leading-tight">{product.name}</h1>

              {/* Rating */}
              <div className="flex flex-wrap items-center gap-3">
                <StarRating rating={Math.round(averageRating || 0)} />
                <span className="text-white/50 text-sm">({reviewCount} reviews)</span>
                <button
                  type="button"
                  onClick={handleWriteReviewClick}
                  className="text-xs text-neon hover:underline font-medium"
                >
                  {myReview ? 'Edit Your Review' : 'Write a Review'}
                </button>
                {product.soldCount > 10 && (
                  <span className="text-xs text-white/30">{product.soldCount}+ sold</span>
                )}
              </div>

              {/* Price */}
              <div className="flex items-center gap-4">
                <span className="text-4xl font-bold">₹{price.toLocaleString()}</span>
                {product.salePrice && (
                  <>
                    <span className="text-xl text-white/30 line-through">₹{product.price.toLocaleString()}</span>
                    <span className="badge-sale text-white text-sm px-3 py-1 rounded-full font-semibold">Save {discount}%</span>
                  </>
                )}
              </div>

              <hr className="border-white/10" />

              {/* Color Selection */}
              {normalizedColors.length > 0 && (
                <div>
                  <p className="text-sm text-white/60 mb-3">
                    Color: <span className="text-white font-medium">{selectedColor || 'Select color'}</span>
                  </p>
                  <div className="flex gap-3 flex-wrap">
                    {normalizedColors.map(c => (
                      <button
                        key={c}
                        onClick={() => setSelectedColor(c)}
                        title={c}
                        className={`px-4 py-2 rounded-xl text-sm transition-all border ${selectedColor === c ? 'border-neon text-neon bg-neon/10' : 'border-white/20 hover:border-white/50 text-white/70'
                          }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Size Selection */}
              {normalizedSizes.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-sm text-white/60">
                      Size: <span className="text-white font-medium">{selectedSize || 'Select size'}</span>
                    </p>
                    <Link href="/size-guide" className="text-xs text-neon hover:underline">Size Guide</Link>
                  </div>
                  <div className="flex gap-3 flex-wrap">
                    {normalizedSizes.map(s => (
                      <button
                        key={s}
                        onClick={() => setSelectedSize(s)}
                        className={`min-w-[3rem] h-12 px-4 rounded-xl text-sm font-medium transition-all ${selectedSize === s
                          ? 'gradient-neon text-black font-bold border border-transparent'
                          : 'border border-white/20 text-white/70 hover:border-white/50 hover:text-white'
                          }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Quantity */}
              <div className="flex items-center gap-4">
                <p className="text-sm text-white/60">Qty:</p>
                <div className="flex items-center glass rounded-full">
                  <button onClick={() => setQuantity(q => Math.max(1, q - 1))} className="w-10 h-10 flex items-center justify-center text-white/60 hover:text-white transition-colors">−</button>
                  <span className="w-8 text-center font-medium">{quantity}</span>
                  <button onClick={() => setQuantity(q => q + 1)} className="w-10 h-10 flex items-center justify-center text-white/60 hover:text-white transition-colors">+</button>
                </div>
              </div>

              {/* Add to Cart / Buy Now */}
              <div className="flex gap-4">
                {product.stock_status === 'out_of_stock' ? (
                  <button disabled className="flex-1 py-4 border border-red-500/30 bg-red-500/10 rounded-xl text-red-500 font-bold tracking-widest uppercase cursor-not-allowed">
                    Out of Stock
                  </button>
                ) : (
                  <>
                    <button
                      onClick={handleAddToCart}
                      className="flex-1 py-4 border border-white/20 rounded-xl font-semibold tracking-wide hover:border-neon/50 hover:text-neon hover:bg-neon/5 transition-all"
                    >
                      Add to Cart
                    </button>
                  </>
                )}
                <button
                  onClick={() => toggleWishlist(product)}
                  className={`w-14 h-14 rounded-xl border transition-all flex items-center justify-center ${isWishlisted(productId) ? 'bg-red-500/20 border-red-500/30 text-red-400' : 'border-white/20 text-white/40 hover:border-red-400/30 hover:text-red-400'
                    }`}
                >
                  <svg className={`w-6 h-6 ${isWishlisted(productId) ? 'fill-current' : 'fill-none stroke-current'}`} viewBox="0 0 24 24">
                    <path strokeWidth={1.5} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                  </svg>
                </button>
              </div>

              {product.stock_status !== 'out_of_stock' && (
                <div className="glass p-4 rounded-xl space-y-4 border border-white/10">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-white/60">Subtotal:</span>
                    <span className="font-bold text-white">₹{(price * quantity).toLocaleString()}</span>
                  </div>

                  {buyNowDiscount.isValid && (
                    <div className="flex justify-between items-center text-sm text-neon p-2 bg-neon/5 border border-neon/20 rounded-lg">
                      <span>Promo: {buyNowDiscount.code}</span>
                      <span className="font-bold">-₹{buyNowDiscount.amount.toLocaleString()}</span>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Promo Code (Optional)"
                      value={buyNowPromo}
                      onChange={(e) => setBuyNowPromo(e.target.value)}
                      className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-neon uppercase"
                    />
                    <button
                      onClick={handleApplyPromo}
                      disabled={validatingPromo || !buyNowPromo.trim()}
                      className="px-4 py-2 bg-neon/10 text-neon rounded-lg text-sm font-semibold hover:bg-neon/20 transition-colors disabled:opacity-50"
                    >
                      {validatingPromo ? '...' : 'Apply'}
                    </button>
                  </div>

                  <button
                    onClick={handleBuyNow}
                    className="w-full py-4 gradient-neon rounded-xl text-black font-bold tracking-wide hover:shadow-[0_0_25px_rgba(200,255,0,0.4)] transition-all flex items-center justify-center gap-2"
                  >
                    Buy Now
                    {buyNowDiscount.isValid && `• ₹${((price * quantity) - buyNowDiscount.amount).toLocaleString()}`}
                  </button>

                  <button
                    type="button"
                    onClick={() => setProductEnquiryOpen(true)}
                    className="w-full py-3 glass border border-white/15 hover:border-neon/40 rounded-xl text-xs font-bold uppercase tracking-widest text-white/80 hover:text-neon transition-all"
                  >
                    Ask a Question / Enquire About Product
                  </button>
                </div>
              )}

              {product.stock_status === 'out_of_stock' && (
                <button
                  type="button"
                  onClick={() => setProductEnquiryOpen(true)}
                  className="w-full py-3 glass border border-white/15 hover:border-neon/40 rounded-xl text-xs font-bold uppercase tracking-widest text-white/80 hover:text-neon transition-all"
                >
                  Enquire About Restock / Custom Order
                </button>
              )}

              {/* Shipping badge */}
              <div className="flex gap-4 text-xs text-white/40">
                <span>🚚 Free shipping over ₹999</span>
                <span>↩️ 30-day returns</span>
              </div>

              <hr className="border-white/10" />

              {/* Description */}
              <div>
                <p className="text-sm leading-relaxed text-white/60">{product.description}</p>
              </div>

              {/* Tabs: Details / Reviews */}
              <div id="product-reviews">
                <div className="flex gap-6 border-b border-white/10 mb-6">
                  {['details', 'reviews'].map(tab => (
                    <button
                      key={tab}
                      onClick={() => setActiveTab(tab)}
                      className={`pb-3 text-sm capitalize tracking-wide transition-colors ${activeTab === tab ? 'text-neon border-b-2 border-neon -mb-px' : 'text-white/40 hover:text-white'
                        }`}
                    >
                      {tab} {tab === 'reviews' && `(${reviewCount})`}
                    </button>
                  ))}
                </div>

                {activeTab === 'details' && (
                  <div className="space-y-3 text-sm">
                    {product.store && (
                      <div className="flex gap-4">
                        <span className="text-white/40 w-28">Seller Store</span>
                        <Link href={`/stores/${product.store.slug}`} className="text-neon hover:underline">
                          {product.store.name} ({product.store.store_code})
                        </Link>
                      </div>
                    )}
                    {(product.fabric || product.material) && (
                      <div className="flex gap-4"><span className="text-white/40 w-28">Fabric</span><span>{product.fabric || product.material}</span></div>
                    )}
                    {product.gsm && <div className="flex gap-4"><span className="text-white/40 w-28">GSM Weight</span><span>{product.gsm} GSM</span></div>}
                    {product.moq > 1 && <div className="flex gap-4"><span className="text-white/40 w-28">Min Order</span><span>{product.moq} pcs</span></div>}
                    {product.fit && <div className="flex gap-4"><span className="text-white/40 w-28">Fit</span><span>{product.fit}</span></div>}
                    {product.careInstructions && <div className="flex gap-4"><span className="text-white/40 w-28">Care</span><span>{product.careInstructions}</span></div>}
                    {product.occasion?.length > 0 && <div className="flex gap-4"><span className="text-white/40 w-28">Occasion</span><span>{product.occasion.join(', ')}</span></div>}
                  </div>
                )}

                {activeTab === 'reviews' && (
                  <div className="space-y-6">
                    {/* Write or edit review (any signed-in customer; moderated by admin) */}
                    {!user ? (
                      <div className="glass rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h4 className="font-medium text-white text-sm">Customer Reviews</h4>
                          <p className="text-xs text-white/50 mt-0.5">Sign in with your account to share a review for this product.</p>
                        </div>
                        <Link
                          href={`/login?redirect=${encodeURIComponent(reviewReturnPath)}`}
                          className="px-5 py-2.5 gradient-neon text-black font-bold text-xs uppercase tracking-widest rounded-lg text-center"
                        >
                          Write a Review
                        </Link>
                      </div>
                    ) : myReview && !editingMyReview ? (
                      <div className="glass rounded-xl p-5 border border-neon/25 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <h4 className="font-medium text-white text-sm">Your Review</h4>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-full font-semibold uppercase tracking-wider border ${myReview.is_approved
                                ? 'bg-green-500/15 text-green-400 border-green-500/30'
                                : 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30'
                                }`}
                            >
                              {myReview.is_approved ? 'Published' : 'Pending Approval'}
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-xs text-white/35">
                              {new Date(myReview.updated_at || myReview.created_at).toLocaleDateString()}
                            </span>
                            <button
                              type="button"
                              onClick={() => startEditingReview(myReview)}
                              className="px-3 py-1.5 rounded-lg border border-neon/40 text-neon hover:bg-neon/10 text-xs font-semibold transition-colors"
                            >
                              Edit Review
                            </button>
                          </div>
                        </div>
                        <StarRating rating={myReview.rating} />
                        <div>
                          <h5 className="font-medium text-sm text-white mb-1">{myReview.title}</h5>
                          <p className="text-white/65 text-sm">{myReview.comment}</p>
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={handleSubmitReview} className="glass rounded-xl p-5 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-medium text-white">
                            {myReview ? 'Edit Your Review' : 'Write a Review'}
                          </h4>
                          {myReview && (
                            <button
                              type="button"
                              onClick={() => setEditingMyReview(false)}
                              className="text-xs text-white/50 hover:text-white"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                        <StarRating rating={reviewForm.rating} setRating={r => setReviewForm(f => ({ ...f, rating: r }))} editable />

                        <input
                          type="text"
                          placeholder="Review title (e.g. Great quality & fit!)"
                          value={reviewForm.title}
                          onChange={e => setReviewForm(f => ({ ...f, title: e.target.value }))}
                          className="input-alona"
                          required
                        />
                        <textarea
                          placeholder="Share your experience with this product..."
                          value={reviewForm.comment}
                          onChange={e => setReviewForm(f => ({ ...f, comment: e.target.value }))}
                          className="input-alona resize-none"
                          rows={3}
                          required
                        />
                        <button type="submit" disabled={submitingReview} className="w-full py-3 gradient-neon rounded-lg text-black font-bold disabled:opacity-50 transition-all hover:shadow-[0_0_20px_rgba(200,255,0,0.3)]">
                          {submitingReview
                            ? (myReview ? 'Saving Changes...' : 'Submitting...')
                            : (myReview ? 'Update Review' : 'Submit Review')}
                        </button>
                      </form>
                    )}

                    {/* Review list */}
                    {reviews.filter((r) => !myReview || r.id !== myReview.id).length === 0 ? (
                      !myReview && <p className="text-white/30 text-sm text-center py-4">No reviews yet. Be the first!</p>
                    ) : (
                      reviews
                        .filter((r) => !myReview || r.id !== myReview.id)
                        .map(review => (
                          <div key={review.id} className="glass rounded-xl p-5">
                            <div className="flex items-start gap-3 mb-3">
                              {review.user_avatar ? (
                                <img src={review.user_avatar} alt={review.user_name || 'Reviewer'} className="w-9 h-9 rounded-full object-cover" />
                              ) : (
                                <div className="w-9 h-9 rounded-full bg-neon/15 border border-neon/30 text-neon font-bold text-xs flex items-center justify-center flex-shrink-0">
                                  {(review.user_name || 'A')[0].toUpperCase()}
                                </div>
                              )}
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-medium text-sm">{review.user_name}</span>
                                  {review.is_verified_purchase && (
                                    <span className="text-[10px] text-green-400 border border-green-400/20 px-1.5 py-0.5 rounded-full">✓ Verified Purchase</span>
                                  )}
                                </div>
                                <StarRating rating={review.rating} />
                              </div>
                              <span className="text-xs text-white/30">{new Date(review.created_at).toLocaleDateString()}</span>
                            </div>
                            <h4 className="font-medium text-sm mb-1">{review.title}</h4>
                            <p className="text-white/60 text-sm">{review.comment}</p>
                          </div>
                        ))
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Zoom Modal */}
      <AnimatePresence>
        {isZoomed && activeImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4 cursor-zoom-out"
            onClick={() => setIsZoomed(false)}
          >
            <motion.div
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.8 }}
              className="relative max-w-2xl w-full aspect-square"
            >
              <Image src={activeImage} alt={product.name} fill className="object-contain" sizes="80vw" />
            </motion.div>
            <button className="absolute top-6 right-6 text-white/40 hover:text-white">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Product Enquiry Modal */}
      {productEnquiryOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setProductEnquiryOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitProductEnquiry}
            className="w-full max-w-md glass-dark rounded-2xl border border-white/15 p-6 space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] text-neon uppercase tracking-widest">Product Enquiry</p>
                <h2 className="font-heading text-2xl text-white">{product.name}</h2>
                {product.store?.name && (
                  <p className="text-xs text-white/45 mt-0.5">Store: {product.store.name}</p>
                )}
              </div>
              <button type="button" onClick={() => setProductEnquiryOpen(false)} className="text-white/40 hover:text-white">✕</button>
            </div>
            <input
              type="text"
              required
              placeholder="Your Name *"
              value={productEnquiryForm.customer_name}
              onChange={(e) => setProductEnquiryForm((f) => ({ ...f, customer_name: e.target.value }))}
              className="input-alona text-sm w-full"
            />
            <input
              type="tel"
              required
              placeholder="Phone / WhatsApp *"
              value={productEnquiryForm.customer_phone}
              onChange={(e) => setProductEnquiryForm((f) => ({ ...f, customer_phone: e.target.value }))}
              className="input-alona text-sm w-full"
            />
            <input
              type="email"
              placeholder="Email (optional)"
              value={productEnquiryForm.customer_email}
              onChange={(e) => setProductEnquiryForm((f) => ({ ...f, customer_email: e.target.value }))}
              className="input-alona text-sm w-full"
            />
            <textarea
              rows={3}
              required
              placeholder="Ask about fit, fabric, delivery timeline, or bulk availability..."
              value={productEnquiryForm.message}
              onChange={(e) => setProductEnquiryForm((f) => ({ ...f, message: e.target.value }))}
              className="input-alona text-sm w-full"
            />
            {savedEnquiryWa ? (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-2 text-xs">
                <p className="text-emerald-200">
                  Saved ({savedEnquiryWa.ref}). Open WhatsApp and manually press Send to share with ALONA LABEL.
                </p>
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setSavedEnquiryWa(null);
                      setProductEnquiryOpen(false);
                    }}
                    className="px-3 py-1.5 rounded border border-white/15 text-white/70"
                  >
                    Done
                  </button>
                  {savedEnquiryWa.whatsappUrl && (
                    <a
                      href={savedEnquiryWa.whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-4 py-1.5 rounded gradient-neon text-black font-bold"
                    >
                      Open WhatsApp ↗
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <button
                type="submit"
                disabled={submittingProductEnquiry}
                className="w-full py-3.5 gradient-neon text-black font-bold text-xs uppercase tracking-widest rounded-xl disabled:opacity-50"
              >
                {submittingProductEnquiry ? 'SAVING...' : 'SAVE & OPEN WHATSAPP'}
              </button>
            )}
          </form>
        </div>
      )}
    </>
  );
}

export async function getServerSideProps(context) {
  try {
    const { slug } = context.params;
    const { supabaseAdmin, getActiveStores, PUBLIC_PRODUCT_COLUMNS } = await import('../../lib/supabaseAdmin');

    const { storeMap, activeStoreIds, error: storeErr } = await getActiveStores();
    if (storeErr || activeStoreIds.length === 0) {
      return { props: { product: null } };
    }

    const { data, error } = await supabaseAdmin
      .from('products')
      .select(PUBLIC_PRODUCT_COLUMNS)
      .eq('slug', slug)
      .eq('is_active', true)
      .eq('publication_status', 'published')
      .in('store_id', activeStoreIds)
      .single();

    if (error || !data || !data.store_id || !storeMap.has(data.store_id)) {
      return { props: { product: null } };
    }

    const product = {
      ...data,
      _id: data.id,
      salePrice: data.sale_price,
      isNewArrival: data.is_new_arrival,
      isOnSale: data.is_on_sale,
      isTrending: data.is_trending,
      store: storeMap.get(data.store_id),
    };

    return { props: { product } };
  } catch (error) {
    console.error('Product SSR error:', error);
    return { props: { product: null } };
  }
}

