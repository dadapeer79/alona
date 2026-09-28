// ============================================
// PRODUCT CARD - Hover animations, badges
// ============================================
import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { useCartStore, useWishlistStore, useAuthStore } from '../../lib/store';
import toast from 'react-hot-toast';

export default function ProductCard({ product, index = 0 }) {
  const [hovered, setHovered] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);
  const addToCart = useCartStore(s => s.addToCart);
  const { toggle: toggleWishlist, isWishlisted } = useWishlistStore();
  const { user } = useAuthStore();

  const images = product.images || [];
  const primaryImage = images.find(i => i.isPrimary) || images[0];
  const secondaryImage = images[1];

  const price = product.salePrice || product.price;
  const originalPrice = product.salePrice ? product.price : null;
  const discount = originalPrice ? Math.round((1 - price / originalPrice) * 100) : 0;

  const handleAddToCart = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const size = product.sizes?.[0]?.size || 'M';
    const color = product.colors?.[0]?.name || '';
    addToCart(product, size, color, 1);
  };

  const handleWishlist = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(product);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: index * 0.08 }}
      className="product-card group relative"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setImageIndex(0); }}
    >
      <Link href={`/product/${product.slug || product._id}`}>

        {/* Image Container */}
        <div className="relative overflow-hidden rounded-xl bg-[#111] aspect-[3/4]">
          {/* Main image */}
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
            {product.isNewArrival && (
              <span className="badge-new text-white text-[10px] px-2 py-0.5 rounded-full font-semibold tracking-wide">NEW</span>
            )}
            {product.isOnSale && discount > 0 && (
              <span className="badge-sale text-white text-[10px] px-2 py-0.5 rounded-full font-semibold">-{discount}%</span>
            )}
            {product.isTrending && (
              <span className="badge-trending text-white text-[10px] px-2 py-0.5 rounded-full font-semibold">🔥 HOT</span>
            )}
            {product.isBestseller && (
              <span className="badge-bestseller text-black text-[10px] px-2 py-0.5 rounded-full font-semibold">★ BEST</span>
            )}
          </div>

          {/* Wishlist button */}
          <button
            onClick={handleWishlist}
            className={`absolute top-3 right-3 w-8 h-8 rounded-full glass flex items-center justify-center transition-all duration-200 ${
              hovered ? 'opacity-100 scale-100' : 'opacity-0 scale-75'
            } hover:scale-110`}
          >
            <svg
              className={`w-4 h-4 transition-colors ${isWishlisted(product._id) ? 'fill-red-400 stroke-red-400' : 'fill-none stroke-white'}`}
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
            </svg>
          </button>

          {/* Quick add button */}
          <div className={`absolute bottom-0 left-0 right-0 p-3 transition-all duration-300 ${hovered ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0'}`}>
            <button
              onClick={handleAddToCart}
              className="w-full py-2.5 glass-dark rounded-lg text-xs font-semibold tracking-widest uppercase hover:bg-neon/20 hover:text-neon transition-all border border-white/20 hover:border-neon/30"
            >
              Quick Add
            </button>
          </div>

          {/* 3D badge */}
          {product.model3dUrl && (
            <div className="absolute bottom-3 left-3 glass rounded-full px-2 py-1 text-[9px] text-neon font-medium">
              360°
            </div>
          )}
        </div>

        {/* Product Info */}
        <div className="mt-3 px-1">
          <p className="text-white/40 text-xs uppercase tracking-wider mb-1">{product.subCategory || product.category}</p>
          <h3 className="font-medium text-white/90 leading-tight mb-2 line-clamp-2 group-hover:text-neon transition-colors">
            {product.name}
          </h3>

          {/* Rating */}
          {product.rating > 0 && (
            <div className="flex items-center gap-1 mb-2">
              <div className="flex">
                {[1,2,3,4,5].map(i => (
                  <svg key={i} className={`w-3 h-3 ${i <= Math.round(product.rating) ? 'text-neon fill-neon' : 'text-white/20 fill-white/20'}`} viewBox="0 0 24 24">
                    <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>
                  </svg>
                ))}
              </div>
              <span className="text-[10px] text-white/30">({product.numReviews})</span>
            </div>
          )}

          {/* Price */}
          <div className="flex items-center gap-2">
            <span className="font-semibold text-white">₹{price.toLocaleString()}</span>
            {originalPrice && (
              <span className="text-sm text-white/30 line-through">₹{originalPrice.toLocaleString()}</span>
            )}
          </div>

          {/* Color swatches */}
          {product.colors?.length > 0 && (
            <div className="flex gap-1.5 mt-2">
              {product.colors.slice(0, 5).map(c => (
                <div
                  key={c.name}
                  className="w-3.5 h-3.5 rounded-full border border-white/20"
                  style={{ background: c.hex || '#888' }}
                  title={c.name}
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
