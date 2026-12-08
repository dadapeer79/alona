// ============================================
// WISHLIST PAGE
// ============================================
import { motion } from 'framer-motion';
import { NextSeo } from 'next-seo';
import ProductCard from '../components/product/ProductCard';
import { useWishlistStore } from '../lib/store';

export default function WishlistPage() {
  const { items, toggle } = useWishlistStore();

  return (
    <>
      <NextSeo title="Wishlist - ALONA" />

      <div className="pt-24 min-h-screen">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
          <div className="flex items-end justify-between mb-10">
            <div>
              <p className="text-neon text-xs tracking-widest uppercase mb-1">Your Favourites</p>
              <h1 className="font-heading text-4xl font-bold">Wishlist</h1>
              <p className="text-white/40 text-sm mt-1">{items.length} saved item{items.length !== 1 ? 's' : ''}</p>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-24 gap-6 text-center">
              <motion.div
                animate={{ scale: [1, 1.1, 1] }}
                transition={{ duration: 2, repeat: Infinity }}
                className="text-7xl"
              >❤️</motion.div>
              <div>
                <p className="text-xl font-medium mb-2">Your wishlist is empty</p>
                <p className="text-white/40 text-sm">Save items you love and come back to them anytime</p>
              </div>
              <a href="/shop" className="px-8 py-4 gradient-neon rounded-none text-black font-bold tracking-widest hover:shadow-[0_0_25px_rgba(200,255,0,0.3)] transition-all">
                Browse Collection
              </a>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 sm:gap-6">
              {items.map((product, i) => (
                <ProductCard key={product.id || product._id} product={product} index={i} />
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
