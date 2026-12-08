// ============================================
// PRODUCT CARD - Multi-store badges, hover animations
// ============================================
import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/router';
import { motion } from 'framer-motion';
import { useCartStore, useWishlistStore } from '../../lib/store';

function resolveImageUrl(img) {
  if (!img) return null;
  if (typeof img === 'string') return img;
  return img.url || img.publicUrl || null;
}

export default function ProductCard({ product, index = 0 }) {
  const router = useRouter();
  const [hovered, setHovered] = useState(false);
  const addToCart = useCartStore(s => s.addToCart);
  const { toggle: toggleWishlist, isWishlisted } = useWishlistStore();

  const productId = product.id || product._id;
  const images = Array.isArray(product.images) ? product.images : [];
  const primaryImgObj = images.find(i => i?.isPrimary) || images[0];
  const primaryImage = resolveImageUrl(primaryImgObj);
  const secondaryCandidate = resolveImageUrl(images.find((i) => resolveImageUrl(i) && resolveImageUrl(i) !== primaryImage));
  const secondaryImage = secondaryCandidate || null;

  const salePrice = product.sale_price ?? product.salePrice ?? null;
  const basePrice = product.price ?? 0;
  const price = salePrice && salePrice < basePrice ? salePrice : basePrice;
  const originalPrice = salePrice && salePrice < basePrice ? basePrice : null;
  const discount = originalPrice ? Math.round((1 - price / originalPrice) * 100) : 0;

  const isNewArrival = Boolean(product.is_new_arrival ?? product.isNewArrival);
  const isOnSale = Boolean(product.is_on_sale ?? product.isOnSale ?? originalPrice);
  const isTrending = Boolean(product.is_trending ?? product.isTrending);
  const isBestseller = Boolean(product.is_bestseller ?? product.isBestseller);
  const isSoldOut = product.stock_status === 'out_of_stock';
  const rating = Number(product.rating_average ?? product.rating ?? 0);
  const numReviews = Number(product.num_reviews ?? product.numReviews ?? 0);
  const subCategory = product.sub_category || product.subCategory || product.category;
  const model3dUrl = product.model_3d_url || product.model3dUrl;
  const store = product.store || null;

  const handleAddToCart = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isSoldOut) return;
    const firstSize = product.sizes?.[0]?.size || product.sizes?.[0] || 'M';
    const firstColor = product.colors?.[0]?.name || product.colors?.[0] || '';
    addToCart(product, firstSize, firstColor, 1);
  };

  const handleWishlist = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(product);
  };

  const handleOpenStore = (e) => {
    if (!store?.slug) return;
    e.preventDefault();
    e.stopPropagation();
    router.push(`/stores/${store.slug}`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: Math.min(index, 8) * 0.06 }}
      className="product-card group relative"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <Link href={`/product/${product.slug || productId}`}>
        {/* Image Container */}
        <div className="relative overflow-hidden rounded-xl bg-[#111] aspect-[3/4]">
          {primaryImage ? (
            <Image
              src={hovered && secondaryImage ? secondaryImage : primaryImage}
              alt={product.name}
              fill
              className="object-cover transition-all duration-700"
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-white/10 text-sm">
              No Image
            </div>
          )}

          {/* Hover overlay */}
          <div className={`absolute inset-0 bg-black/20 transition-opacity duration-300 ${hovered ? 'opacity-100' : 'opacity-0'}`} />

          {/* Badges */}
          <div className="absolute top-3 left-3 flex flex-col gap-1.5">
            {isSoldOut && (
              <span className="bg-red-500/90 text-white text-[10px] px-2 py-0.5 rounded-full font-bold tracking-wide">SOLD OUT</span>
            )}
            {isNewArrival && (
              <span className="badge-new text-white text-[10px] px-2 py-0.5 rounded-full font-semibold tracking-wide">NEW</span>
            )}
            {isOnSale && discount > 0 && (
              <span className="badge-sale text-white text-[10px] px-2 py-0.5 rounded-full font-semibold">-{discount}%</span>
            )}
            {isTrending && (
              <span className="badge-trending text-white text-[10px] px-2 py-0.5 rounded-full font-semibold">HOT</span>
            )}
            {isBestseller && (
              <span className="badge-bestseller text-black text-[10px] px-2 py-0.5 rounded-full font-semibold">BEST</span>
            )}
          </div>

          {/* Wishlist button */}
          <button
            type="button"
            onClick={handleWishlist}
            aria-label="Toggle wishlist"
            className={`absolute top-3 right-3 w-8 h-8 rounded-full glass flex items-center justify-center transition-all duration-200 ${
              hovered ? 'opacity-100 scale-100' : 'opacity-0 scale-75'
            } hover:scale-110`}
          >
            <svg
              className={`w-4 h-4 transition-colors ${isWishlisted(productId) ? 'fill-red-400 stroke-red-400' : 'fill-none stroke-white'}`}
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
            </svg>
          </button>

          {/* Quick add button */}
          <div className={`absolute bottom-0 left-0 right-0 p-3 transition-all duration-300 ${hovered ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0'}`}>
            {isSoldOut ? (
              <button
                type="button"
                disabled
                className="w-full py-2.5 bg-black/80 text-red-400 rounded-lg text-xs font-bold tracking-widest uppercase border border-red-500/30 cursor-not-allowed"
              >
                Sold Out
              </button>
            ) : (
              <button
                type="button"
                onClick={handleAddToCart}
                className="w-full py-2.5 glass-dark rounded-lg text-xs font-semibold tracking-widest uppercase hover:bg-neon/20 hover:text-neon transition-all border border-white/20 hover:border-neon/30"
              >
                Quick Add
              </button>
            )}
          </div>

          {/* 3D badge */}
          {model3dUrl && (
            <div className="absolute bottom-3 left-3 glass rounded-full px-2 py-1 text-[9px] text-neon font-medium">
              360°
            </div>
          )}
        </div>

        {/* Product Info */}
        <div className="mt-3 px-1">
          <div className="flex items-center justify-between gap-2 mb-1">
            <p className="text-white/40 text-xs uppercase tracking-wider truncate">{subCategory}</p>
            {store && (
              <button
                type="button"
                onClick={handleOpenStore}
                className={`text-[10px] px-2 py-0.5 rounded-full truncate max-w-[130px] transition-colors ${
                  store.is_alona_official
                    ? 'bg-neon/15 text-neon border border-neon/30 hover:bg-neon/25'
                    : 'bg-white/5 text-white/70 border border-white/10 hover:border-white/30'
                }`}
                title={`View ${store.name}`}
              >
                {store.is_alona_official ? '★ ALONA Official' : store.name}
              </button>
            )}
          </div>

          <h3 className="font-medium text-white/90 leading-tight mb-2 line-clamp-2 group-hover:text-neon transition-colors">
            {product.name}
          </h3>

          {/* Rating */}
          {rating > 0 && (
            <div className="flex items-center gap-1 mb-2">
              <div className="flex">
                {[1, 2, 3, 4, 5].map(i => (
                  <svg key={i} className={`w-3 h-3 ${i <= Math.round(rating) ? 'text-neon fill-neon' : 'text-white/20 fill-white/20'}`} viewBox="0 0 24 24">
                    <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
                  </svg>
                ))}
              </div>
              <span className="text-[10px] text-white/30">({numReviews})</span>
            </div>
          )}

          {/* Price */}
          <div className="flex items-center gap-2">
            <span className="font-semibold text-white">₹{Number(price).toLocaleString()}</span>
            {originalPrice && (
              <span className="text-sm text-white/30 line-through">₹{Number(originalPrice).toLocaleString()}</span>
            )}
          </div>

          {/* Color swatches */}
          {product.colors?.length > 0 && (
            <div className="flex gap-1.5 mt-2">
              {product.colors.slice(0, 5).map((c, idx) => (
                <div
                  key={c?.name || idx}
                  className="w-3.5 h-3.5 rounded-full border border-white/20"
                  style={{ background: c?.hex || c || '#888' }}
                  title={c?.name || String(c)}
                />
              ))}
              {product.colors.length > 5 && (
                <span className="text-xs text-white/30">+{product.colors.length - 5}</span>
              )}
            </div>
          )}
        </div>
      </Link>
    </motion.div>
  );
}
