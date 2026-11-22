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
import { supabase } from '../../lib/supabase';
import toast from 'react-hot-toast';

const ProductViewer3D = dynamic(() => import('../../components/3d/ProductViewer3D'), { ssr: false });

function StarRating({ rating, setRating, editable = false }) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map(i => (
        <button
          key={i}
          onClick={() => editable && setRating(i)}
          className={`transition-transform ${editable ? 'hover:scale-110 cursor-pointer' : 'cursor-default'}`}
        >
          <svg className={`w-5 h-5 ${i <= rating ? 'fill-neon stroke-neon' : 'fill-transparent stroke-white/30'}`} viewBox="0 0 24 24">
            <path strokeWidth={1.5} d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>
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
  const [reviewForm, setReviewForm] = useState({ rating: 5, title: '', comment: '', authorName: '' });
  const [submitingReview, setSubmitingReview] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const [buyNowPromo, setBuyNowPromo] = useState('');
  const [buyNowDiscount, setBuyNowDiscount] = useState({ code: '', amount: 0, isValid: false });
  const [validatingPromo, setValidatingPromo] = useState(false);

  const productId = product?.id || product?._id;

  const fetchReviews = async () => {
    if (!productId) return;
    try {
      const { data, error } = await supabase
        .from('reviews')
        .select('*')
        .eq('product_id', productId)
        .eq('is_approved', true)
        .order('created_at', { ascending: false });
        
      if (!error && data) {
        setReviews(data);
      } else {
        setReviews([]);
      }
    } catch {
      setReviews([]);
    }
  };

  useEffect(() => {
    fetchReviews();
  }, [productId]);

  if (!product) return (
    <div className="min-h-screen flex items-center justify-center">
      <p className="text-white/40">Product not found</p>
    </div>
  );

  const price = product.salePrice || product.price || 0;
  const discount = product.salePrice ? Math.round((1 - product.salePrice / product.price) * 100) : 0;
  const images = product.images || [];
  const reviewCount = reviews.length || product.numReviews || 0;
  const averageRating = useMemo(() => {
    if (reviews.length > 0) {
      const total = reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0);
      return total / reviews.length;
    }
    return Number(product.rating || 0);
  }, [reviews, product.rating]);

  const handleAddToCart = () => {
    if (!selectedSize && product.sizes?.length > 0) {
      toast.error('Please select a size');
      return;
    }
    addToCart(product, selectedSize, selectedColor, quantity);
  };

  const handleApplyPromo = async () => {
    if (!buyNowPromo.trim()) return;
    setValidatingPromo(true);
    try {
      const { data: coupon, error } = await supabase
        .from('coupons')
        .select('*')
        .eq('code', buyNowPromo.trim().toUpperCase())
        .single();

      const subtotal = price * quantity;

      if (error || !coupon) {
        toast.error('Invalid or expired promo code');
        setBuyNowDiscount({ code: '', amount: 0, isValid: false });
      } else if (!coupon.is_active) {
        toast.error('This promo code is currently unavailable');
        setBuyNowDiscount({ code: '', amount: 0, isValid: false });
      } else if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
        toast.error('This promo code has expired');
        setBuyNowDiscount({ code: '', amount: 0, isValid: false });
      } else if (coupon.min_order_amount && subtotal < coupon.min_order_amount) {
        toast.error(`Minimum order amount is ₹${coupon.min_order_amount}`);
        setBuyNowDiscount({ code: '', amount: 0, isValid: false });
      } else {
        let discount = 0;
        if (coupon.discount_type === 'percentage') {
          discount = subtotal * (coupon.discount_value / 100);
          if (coupon.max_discount && discount > coupon.max_discount) discount = coupon.max_discount;
        } else {
          discount = coupon.discount_value;
        }
        discount = Math.min(discount, subtotal);
        setBuyNowDiscount({ code: coupon.code, amount: discount, isValid: true });
        toast.success('Promo code applied!');
      }
    } catch (err) {
      toast.error('Failed to apply promo code');
    }
    setValidatingPromo(false);
  };

  const handleBuyNow = () => {
    if (!selectedSize && product.sizes?.length > 0) {
      toast.error('Please select a size');
      return;
    }
    
    const number = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '917975213690';
    let text = `*New Order from ALONA LABEL*%0A%0A`;
    text += `• ${quantity}x ${product.name} `;
    if (selectedSize) text += `(Size: ${selectedSize}) `;
    if (selectedColor) text += `(Color: ${selectedColor}) `;
    
    const subtotal = price * quantity;
    text += `- ₹${subtotal.toLocaleString()}%0A`;
    text += `%0A*Subtotal:* ₹${subtotal.toLocaleString()}%0A`;
    
    let finalTotal = subtotal;
    if (buyNowDiscount.isValid && buyNowDiscount.amount > 0) {
      text += `*Promo Code:* ${buyNowDiscount.code}%0A`;
      text += `*Discount:* -₹${buyNowDiscount.amount.toLocaleString()}%0A`;
      finalTotal = subtotal - buyNowDiscount.amount;
    }
    
    text += `*Final Total:* ₹${finalTotal.toLocaleString()}%0A%0A`;
    text += `Please let me know how to proceed with the payment and shipping details.`;
    
    window.open(`https://wa.me/${number}?text=${text}`, '_blank');
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    const reviewerName = user?.name || reviewForm.authorName?.trim() || user?.email?.split('@')[0] || 'Customer';
    setSubmitingReview(true);
    try {
      const newReview = {
        product_id: productId,
        user_id: user?.id || null,
        user_name: reviewerName,
        rating: Number(reviewForm.rating) || 5,
        title: reviewForm.title?.trim() || 'Review',
        comment: reviewForm.comment?.trim() || '',
        is_approved: true, // Auto-approved so it displays immediately
      };
      
      const { error } = await supabase.from('reviews').insert(newReview);
      
      if (error) throw error;
      
      setReviewForm({ rating: 5, title: '', comment: '', authorName: '' });
      toast.success('Thank you! Your review has been published.');
      fetchReviews();
    } catch (err) {
      toast.error(err.message || 'Failed to submit review');
    }
    setSubmitingReview(false);
  };

  return (
    <>
      <NextSeo
        title={`${product.name} - ALONA`}
        description={product.shortDescription || product.description}
        openGraph={{ images: [{ url: images[0] }] }}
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
                    {images[selectedImage] ? (
                      <Image
                        src={images[selectedImage]}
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

                    {/* Zoom hint */}
                    <div className="absolute bottom-4 right-4 glass rounded-full px-3 py-1 text-xs text-white/40">
                      Click to zoom
                    </div>
                  </div>

                  {/* Thumbnails */}
                  {images.length > 1 && (
                    <div className="flex gap-3 mt-4 overflow-x-auto pb-2">
                      {images.map((img, i) => (
                        <button
                          key={i}
                          onClick={() => setSelectedImage(i)}
                          className={`relative w-20 h-24 rounded-xl overflow-hidden flex-shrink-0 transition-all ${
                            i === selectedImage ? 'ring-2 ring-neon' : 'ring-1 ring-white/10 opacity-60 hover:opacity-100'
                          }`}
                        >
                          <Image src={img} alt="" fill className="object-cover" sizes="80px" />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Right: Product Info */}
            <div className="space-y-6">
              {/* Category */}
              <p className="text-neon text-xs tracking-[0.3em] uppercase">{product.subCategory || product.category}</p>

              {/* Name */}
              <h1 className="font-heading text-4xl font-bold leading-tight">{product.name}</h1>

              {/* Rating */}
              <div className="flex items-center gap-3">
                <StarRating rating={Math.round(averageRating || 0)} />
                <span className="text-white/50 text-sm">({reviewCount} reviews)</span>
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
              {product.colors?.length > 0 && (
                <div>
                  <p className="text-sm text-white/60 mb-3">
                    Color: <span className="text-white font-medium">{selectedColor || 'Select color'}</span>
                  </p>
                  <div className="flex gap-3 flex-wrap">
                    {product.colors.map(c => (
                      <button
                        key={c}
                        onClick={() => setSelectedColor(c)}
                        title={c}
                        className={`px-4 py-2 rounded-xl text-sm transition-all border ${
                          selectedColor === c ? 'border-neon text-neon bg-neon/10' : 'border-white/20 hover:border-white/50 text-white/70'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Size Selection */}
              {product.sizes?.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-sm text-white/60">
                      Size: <span className="text-white font-medium">{selectedSize || 'Select size'}</span>
                    </p>
                    <button className="text-xs text-neon hover:underline">Size Guide</button>
                  </div>
                  <div className="flex gap-3 flex-wrap">
                    {product.sizes.map(s => (
                      <button
                        key={s}
                        onClick={() => setSelectedSize(s)}
                        className={`min-w-[3rem] h-12 px-4 rounded-xl text-sm font-medium transition-all ${
                          selectedSize === s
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
                  className={`w-14 h-14 rounded-xl border transition-all flex items-center justify-center ${
                    isWishlisted(product._id) ? 'bg-red-500/20 border-red-500/30 text-red-400' : 'border-white/20 text-white/40 hover:border-red-400/30 hover:text-red-400'
                  }`}
                >
                  <svg className={`w-6 h-6 ${isWishlisted(product._id) ? 'fill-current' : 'fill-none stroke-current'}`} viewBox="0 0 24 24">
                    <path strokeWidth={1.5} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/>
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
                </div>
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
              <div>
                <div className="flex gap-6 border-b border-white/10 mb-6">
                  {['details', 'reviews'].map(tab => (
                    <button
                      key={tab}
                      onClick={() => setActiveTab(tab)}
                      className={`pb-3 text-sm capitalize tracking-wide transition-colors ${
                        activeTab === tab ? 'text-neon border-b-2 border-neon -mb-px' : 'text-white/40 hover:text-white'
                      }`}
                    >
                      {tab} {tab === 'reviews' && `(${reviewCount})`}
                    </button>
                  ))}
                </div>

                {activeTab === 'details' && (
                  <div className="space-y-3 text-sm">
                    {product.material && <div className="flex gap-4"><span className="text-white/40 w-28">Material</span><span>{product.material}</span></div>}
                    {product.fit && <div className="flex gap-4"><span className="text-white/40 w-28">Fit</span><span>{product.fit}</span></div>}
                    {product.careInstructions && <div className="flex gap-4"><span className="text-white/40 w-28">Care</span><span>{product.careInstructions}</span></div>}
                    {product.occasion?.length > 0 && <div className="flex gap-4"><span className="text-white/40 w-28">Occasion</span><span>{product.occasion.join(', ')}</span></div>}
                  </div>
                )}

                {activeTab === 'reviews' && (
                  <div className="space-y-6">
                    {/* Write review */}
                    <form onSubmit={handleSubmitReview} className="glass rounded-xl p-5 space-y-4">
                      <h4 className="font-medium text-white">Write a Review</h4>
                      <StarRating rating={reviewForm.rating} setRating={r => setReviewForm(f => ({...f, rating: r}))} editable />
                      
                      {!user && (
                        <input
                          type="text"
                          placeholder="Your Name (e.g. Shoukath)"
                          value={reviewForm.authorName || ''}
                          onChange={e => setReviewForm(f => ({...f, authorName: e.target.value}))}
                          className="input-alona"
                          required
                        />
                      )}

                      <input
                        type="text"
                        placeholder="Review title (e.g. Great quality & fit!)"
                        value={reviewForm.title}
                        onChange={e => setReviewForm(f => ({...f, title: e.target.value}))}
                        className="input-alona"
                        required
                      />
                      <textarea
                        placeholder="Share your experience with this product..."
                        value={reviewForm.comment}
                        onChange={e => setReviewForm(f => ({...f, comment: e.target.value}))}
                        className="input-alona resize-none"
                        rows={3}
                        required
                      />
                      <button type="submit" disabled={submitingReview} className="w-full py-3 gradient-neon rounded-lg text-black font-bold disabled:opacity-50 transition-all hover:shadow-[0_0_20px_rgba(200,255,0,0.3)]">
                        {submitingReview ? 'Submitting...' : 'Post Review'}
                      </button>
                    </form>

                    {/* Review list */}
                    {reviews.length === 0 ? (
                      <p className="text-white/30 text-sm text-center py-4">No reviews yet. Be the first!</p>
                    ) : (
                      reviews.map(review => (
                        <div key={review.id} className="glass rounded-xl p-5">
                          <div className="flex items-start gap-3 mb-3">
                            <img src={review.user_avatar || '/images/default-avatar.png'} className="w-9 h-9 rounded-full object-cover" />
                            <div className="flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-sm">{review.user_name}</span>
                                <span className="text-[10px] text-green-400 border border-green-400/20 px-1.5 py-0.5 rounded-full">✓ Verified</span>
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
        {isZoomed && images[selectedImage] && (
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
              <Image src={images[selectedImage].url} alt="" fill className="object-contain" sizes="80vw" />
            </motion.div>
            <button className="absolute top-6 right-6 text-white/40 hover:text-white">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

import { createClient } from '@supabase/supabase-js';

export async function getServerSideProps(context) {
  try {
    const { slug } = context.params;
    
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    
    if (!supabaseUrl || supabaseUrl.includes('placeholder')) {
      return { props: { product: null } };
    }
    
    const supabase = createClient(supabaseUrl, supabaseKey);
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('slug', slug)
      .eq('is_active', true)
      .single();

    if (error || !data) {
      return { props: { product: null } };
    }

    // Normalize field names (Supabase snake_case → component camelCase compatibility)
    const product = {
      ...data,
      _id: data.id,
      salePrice: data.sale_price,
      isNewArrival: data.is_new_arrival,
      isOnSale: data.is_on_sale,
      isTrending: data.is_trending,
    };

    return { props: { product } };
  } catch (error) {
    console.error('Product SSR error:', error);
    return { props: { product: null } };
  }
}

