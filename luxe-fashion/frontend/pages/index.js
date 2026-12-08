// ============================================
// ALONA — Streetwear Homepage
// ============================================
import dynamic from 'next/dynamic';
import { motion, useScroll, useTransform } from 'framer-motion';
import Link from 'next/link';
import Image from 'next/image';
import { NextSeo } from 'next-seo';
import ProductCard from '../components/product/ProductCard';
import { productAPI } from '../lib/api';

// 3D canvas — no SSR
const HeroCanvas = dynamic(() => import('../components/3d/HeroCanvas'), { ssr: false });

// ─── Hero Section ────────────────────────────
function HeroSection({ banner }) {
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 500], [0, 150]);
  const opacity = useTransform(scrollY, [0, 400], [1, 0]);

  return (
    <section className="relative h-screen min-h-[700px] flex items-center overflow-hidden">
      {/* 3D Background or Image */}
      {banner?.image_url ? (
        <div className="absolute inset-0">
          <Image 
            src={banner.image_url} 
            alt={banner?.title || 'ALONA Hero'} 
            layout="fill" 
            objectFit="cover" 
            className="opacity-70"
            priority
          />
        </div>
      ) : (
        <motion.div style={{ y }} className="absolute inset-0">
          <HeroCanvas />
        </motion.div>
      )}

      {/* Overlay */}
      <div className="hero-overlay absolute inset-0" />

      {/* Scanline effect */}
      <div className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.03) 2px, rgba(0,0,0,0.03) 4px)',
        }}
      />

      {/* Content */}
      <motion.div style={{ opacity }}
        className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 w-full"
      >
        <motion.div
          initial={{ opacity: 0, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.2 }}
        >
          {/* Label */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.5 }}
            className="flex items-center gap-3 mb-6"
          >
            <div className="w-8 h-px bg-neon" />
            <span className="font-mono text-neon text-xs tracking-[0.3em] uppercase">SS25 Drop One</span>
          </motion.div>

          {/* Main heading */}
          <h1 className="font-heading leading-none mb-6">
            <span
              className="block text-white"
              style={{ fontSize: 'clamp(72px, 12vw, 160px)' }}
            >
              {banner?.title ? banner.title.split(' ')[0] : "DON'T"}
            </span>
            <span
              className="block text-gradient-neon neon-glow"
              style={{ fontSize: 'clamp(72px, 12vw, 160px)' }}
            >
              {banner?.title ? banner.title.split(' ')[1] : "FOLLOW"}
            </span>
            <span
              className="block text-white"
              style={{ fontSize: 'clamp(72px, 12vw, 160px)' }}
            >
              {banner?.title ? banner.title.split(' ').slice(2).join(' ') : "RULES."}
            </span>
          </h1>

          {/* Sub text */}
          <p className="text-white/50 text-base sm:text-lg mb-10 max-w-md font-light tracking-wide">
            Premium men's streetwear. Limited drops. Unlimited attitude.
          </p>

          {/* CTAs */}
          <div className="flex flex-col sm:flex-row gap-4">
            <Link href={banner?.button_link || "/shop"}
              className="group relative inline-flex items-center justify-center gap-3 px-10 py-4 gradient-neon rounded-none text-black font-bold tracking-[0.2em] uppercase text-sm hover:shadow-[0_0_40px_rgba(200,255,0,0.5)] hover:-translate-y-1 transition-all"
            >
              {banner?.button_text || "Shop the Drop"}
              <span className="transition-transform group-hover:translate-x-2">→</span>
            </Link>
            <Link href="/shop?filter=new"
              className="inline-flex items-center justify-center gap-3 px-10 py-4 border border-neon/30 text-white/70 hover:text-neon hover:border-neon font-medium tracking-[0.2em] uppercase text-sm transition-all"
            >
              New Arrivals
            </Link>
          </div>

          {/* Stats bar */}
          <div className="flex items-center gap-8 mt-14 pt-8 border-t border-white/10">
            {[
              { value: '500+', label: 'Styles' },
              { value: 'Limited', label: 'Drops' },
              { value: '100%', label: 'Authentic' },
            ].map(s => (
              <div key={s.label}>
                <p className="font-heading text-2xl text-neon">{s.value}</p>
                <p className="text-white/30 text-xs tracking-widest uppercase mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Scroll indicator */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.5 }}
          className="absolute bottom-10 right-8 flex flex-col items-center gap-2"
        >
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ duration: 1.5, repeat: Infinity }}
            className="w-px h-10 bg-gradient-to-b from-neon/60 to-transparent"
          />
          <span className="font-mono text-white/20 text-[9px] tracking-[0.3em] rotate-90 mt-2">SCROLL</span>
        </motion.div>
      </motion.div>

      {/* Brand name watermark bottom-right */}
      <div className="absolute bottom-6 right-6 font-heading text-[80px] leading-none text-white/[0.03] pointer-events-none select-none">
        ALONA
      </div>
    </section>
  );
}

// ─── Marquee ticker ───────────────────────────
function MarqueeTicker() {
  const items = ['NEW DROP', 'SS25', 'LIMITED', 'ALONA', 'STREETWEAR', 'AUTHENTIC', 'PREMIUM'];
  return (
    <div className="bg-neon text-black py-2.5 overflow-hidden flex items-center">
      <div className="flex items-center animate-marquee whitespace-nowrap">
        {[...items, ...items, ...items, ...items].map((item, i) => (
          <span key={i} className="font-heading text-sm tracking-[0.2em] mx-6">{item} <span className="text-black/30">•</span></span>
        ))}
      </div>
    </div>
  );
}

// ─── Category Grid (Men's only) ───────────────
function CategoryGrid() {
  const categories = [
    { name: 'Tops', href: '/shop?subCategory=tops', label: 'T-SHIRTS / HOODIES / SHIRTS', color: 'from-neon/10' },
    { name: 'Bottoms', href: '/shop?subCategory=bottoms', label: 'JEANS / CARGOS / SHORTS', color: 'from-blue-500/10' },
    { name: 'Outerwear', href: '/shop?subCategory=outerwear', label: 'JACKETS / BOMBERS / COATS', color: 'from-purple-500/10' },
    { name: 'Accessories', href: '/shop?category=accessories', label: 'CAPS / BAGS / BELTS', color: 'from-orange-500/10' },
  ];

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
      <div className="flex items-center gap-4 mb-10">
        <div className="w-6 h-px bg-neon" />
        <span className="font-mono text-neon text-xs tracking-[0.3em] uppercase">Shop by Category</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {categories.map((cat, i) => (
          <motion.div
            key={cat.name}
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
          >
            <Link href={cat.href}>
              <div className={`group relative bg-gradient-to-br ${cat.color} to-transparent border border-white/8 hover:border-neon/30 h-40 flex flex-col justify-end p-5 cursor-pointer transition-all hover:-translate-y-1 overflow-hidden`}>
                {/* Corner marks */}
                <div className="absolute top-0 left-0 w-4 h-4 border-t border-l border-neon/0 group-hover:border-neon/50 transition-all" />
                <div className="absolute bottom-0 right-0 w-4 h-4 border-b border-r border-neon/0 group-hover:border-neon/50 transition-all" />

                <p className="text-[10px] font-mono text-white/40 group-hover:text-neon/60 tracking-widest mb-2 transition-colors">{cat.label}</p>
                <h3 className="font-heading text-3xl text-white group-hover:text-neon tracking-wider transition-colors">{cat.name}</h3>

                <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity text-neon text-lg">→</div>
              </div>
            </Link>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

// ─── Products Section ─────────────────────────
function ProductsSection({ title, label, products, href }) {
  const isEmpty = !products || products.length === 0;
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="flex items-end justify-between mb-10">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-5 h-px bg-neon" />
            <span className="font-mono text-neon text-[10px] tracking-[0.3em] uppercase">{label}</span>
          </div>
          <h2 className="font-heading text-5xl tracking-wider">{title}</h2>
        </div>
        <Link href={href}
          className="hidden sm:flex items-center gap-2 text-xs font-mono text-white/40 hover:text-neon transition-colors tracking-wider border border-white/10 hover:border-neon/30 px-4 py-2"
        >
          VIEW ALL <span>→</span>
        </Link>
      </div>

      {isEmpty ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 sm:gap-6">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="aspect-[3/4] bg-white/[0.03] border border-white/5 flex flex-col justify-end p-4 animate-pulse">
              <div className="h-2 bg-white/10 rounded mb-2 w-3/4" />
              <div className="h-3 bg-white/10 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 sm:gap-6">
          {products.map((product, i) => (
            <ProductCard key={product._id} product={product} index={i} />
          ))}
        </div>
      )}
    </section>
  );
}

// ─── Bold Drop Banner ─────────────────────────
function DropBanner() {
  return (
    <section className="mx-4 sm:mx-6 my-8 relative overflow-hidden" style={{ minHeight: 320 }}>
      {/* Background */}
      <div className="absolute inset-0 bg-[#0f0f0f] border border-neon/15" />
      <div className="absolute inset-0" style={{
        background: 'radial-gradient(ellipse at 30% 50%, rgba(200,255,0,0.08) 0%, transparent 60%)',
      }} />

      {/* Big watermark text */}
      <div className="absolute right-0 top-1/2 -translate-y-1/2 font-heading text-[180px] leading-none text-neon/[0.04] pointer-events-none select-none">
        SALE
      </div>

      {/* Content */}
      <div className="relative z-10 flex items-center h-full min-h-[320px] px-8 sm:px-16">
        <div>
          <span className="font-mono text-neon text-xs tracking-[0.4em] uppercase mb-4 block">Limited Time</span>
          <h2 className="font-heading leading-none mb-4"
            style={{ fontSize: 'clamp(56px, 8vw, 100px)' }}
          >
            <span className="text-white">UP TO </span>
            <span className="text-gradient-neon">50% OFF</span>
          </h2>
          <p className="text-white/40 mb-8 font-mono text-sm">Use code <span className="text-neon font-bold">ALONA50</span> at checkout</p>
          <Link href="/shop?filter=sale"
            className="inline-flex items-center gap-3 px-8 py-4 gradient-neon text-black font-bold tracking-[0.2em] uppercase text-sm hover:shadow-[0_0_40px_rgba(200,255,0,0.4)] transition-all hover:-translate-y-1"
          >
            Grab the Deal
          </Link>
        </div>
      </div>

      {/* Decorative lines */}
      <div className="absolute top-6 right-8 flex flex-col gap-2">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="h-px bg-neon/10" style={{ width: 80 - i * 12 }} />
        ))}
      </div>
    </section>
  );
}

// ─── Verified Marketplace Stores Section ─────
function FeaturedStoresSection({ stores }) {
  if (!stores || stores.length === 0) return null;

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
        <div>
          <span className="font-mono text-neon text-xs tracking-[0.3em] uppercase">Verified Labels</span>
          <h2 className="font-heading text-4xl sm:text-5xl text-white mt-1 tracking-wide">FEATURED STORES</h2>
        </div>
        <div className="flex items-center gap-4">
          <Link href="/become-a-seller" className="text-xs font-mono text-white/50 hover:text-white tracking-wider uppercase">
            Sell on ALONA
          </Link>
          <Link href="/stores" className="text-sm font-mono text-neon hover:underline tracking-wider uppercase">
            View All Stores →
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {stores.map((store) => (
          <Link
            key={store.id}
            href={`/stores/${store.slug}`}
            className={`group glass rounded-2xl p-5 border transition-all flex items-center gap-4 ${
              store.is_alona_official
                ? 'border-neon/35 hover:border-neon'
                : 'border-white/10 hover:border-white/30'
            }`}
          >
            <div className="w-14 h-14 rounded-xl bg-black border border-white/15 overflow-hidden flex items-center justify-center flex-shrink-0">
              {store.logo_url ? (
                <img src={store.logo_url} alt={store.name} className="w-full h-full object-cover" />
              ) : (
                <span className="font-heading text-xl text-neon">{store.name?.slice(0, 2)}</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 mb-0.5">
                <h3 className="font-heading text-2xl text-white group-hover:text-neon transition-colors truncate">
                  {store.name}
                </h3>
                {store.is_alona_official && (
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-neon text-black font-bold uppercase">OFFICIAL</span>
                )}
              </div>
              <p className="text-xs text-white/45 truncate">
                {[store.city, store.state].filter(Boolean).join(', ') || 'Pan-India Shipping'}
              </p>
            </div>
            <span className="text-neon text-sm group-hover:translate-x-1 transition-transform">→</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

// ─── Features Strip ───────────────────────────
function FeaturesStrip() {
  const features = [
    { icon: '📦', title: 'Free Delivery', desc: 'Orders above ₹999' },
    { icon: '🔄', title: 'Easy Returns', desc: '30-day policy' },
    { icon: '⚡', title: 'Fast Shipping', desc: '2–5 business days' },
    { icon: '🔒', title: 'Secure Pay', desc: 'UPI & more' },
  ];

  return (
    <section className="border-t border-white/5 py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-2 md:grid-cols-4 gap-6">
        {features.map((f, i) => (
          <motion.div
            key={f.title}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className="flex items-center gap-4 group"
          >
            <div className="w-10 h-10 border border-neon/20 flex items-center justify-center text-xl flex-shrink-0 group-hover:border-neon/50 transition-colors">
              {f.icon}
            </div>
            <div>
              <p className="font-semibold text-sm text-white/90">{f.title}</p>
              <p className="text-white/35 text-xs mt-0.5">{f.desc}</p>
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

// ─── Main Page ────────────────────────────────
export default function HomePage({ newArrivals, trending, bestsellers, heroBanner, featuredStores = [] }) {
  return (
    <>
      <NextSeo
        title="ALONA — Nationwide Streetwear Marketplace"
        description="Official ALONA drops & verified independent Indian streetwear brands, wholesale apparel, and custom printing labs."
        openGraph={{ title: 'ALONA', description: "Don't Follow Rules." }}
      />

      <HeroSection banner={heroBanner} />
      <MarqueeTicker />
      <CategoryGrid />
      <FeaturedStoresSection stores={featuredStores} />

      <ProductsSection
        title="NEW DROPS"
        label="Just Landed"
        products={newArrivals}
        href="/shop?filter=new"
      />

      <DropBanner />

      <ProductsSection
        title="TRENDING"
        label="Right Now"
        products={trending}
        href="/shop?filter=trending"
      />

      <ProductsSection
        title="BESTSELLERS"
        label="Fan Favourites"
        products={bestsellers}
        href="/shop?filter=bestsellers"
      />

      <FeaturesStrip />
    </>
  );
}

// Server-side data fetching scoped strictly to active verified stores
export async function getServerSideProps() {
  try {
    const { supabaseAdmin, getActiveStores, PUBLIC_PRODUCT_COLUMNS } = await import('../lib/supabaseAdmin');
    const { storeMap, activeStoreIds, error: storeErr } = await getActiveStores();

    const [{ data: banners }] = await Promise.all([
      supabaseAdmin.from('hero_banners').select('*').eq('is_active', true).order('display_order').limit(1),
    ]);

    if (storeErr || activeStoreIds.length === 0) {
      return {
        props: {
          newArrivals: [],
          trending: [],
          bestsellers: [],
          featuredStores: [],
          heroBanner: banners?.[0] || null,
        },
      };
    }

    const { sortProductsByStoreRank, compareStoresByRank } = await import('../lib/marketplaceRanking');

    const [newRes, trendRes, bestRes, storesRes] = await Promise.all([
      supabaseAdmin
        .from('products')
        .select(PUBLIC_PRODUCT_COLUMNS)
        .in('store_id', activeStoreIds)
        .eq('is_active', true)
        .eq('publication_status', 'published')
        .eq('is_new_arrival', true)
        .order('created_at', { ascending: false })
        .limit(40),
      supabaseAdmin
        .from('products')
        .select(PUBLIC_PRODUCT_COLUMNS)
        .in('store_id', activeStoreIds)
        .eq('is_active', true)
        .eq('publication_status', 'published')
        .eq('is_trending', true)
        .order('created_at', { ascending: false })
        .limit(40),
      supabaseAdmin
        .from('products')
        .select(PUBLIC_PRODUCT_COLUMNS)
        .in('store_id', activeStoreIds)
        .eq('is_active', true)
        .eq('publication_status', 'published')
        .order('created_at', { ascending: false })
        .limit(40),
      supabaseAdmin
        .from('stores')
        .select('id, store_code, slug, name, logo_url, city, state, is_alona_official, is_verified, is_featured, manual_rank, rank_score')
        .in('id', activeStoreIds)
        .eq('status', 'active'),
    ]);

    const normalize = (items) => {
      const mapped = (items || [])
        .filter((p) => p.store_id && storeMap.has(p.store_id))
        .map((p) => ({
          ...p,
          _id: p.id,
          salePrice: p.sale_price,
          isNewArrival: p.is_new_arrival,
          isOnSale: p.is_on_sale,
          isTrending: p.is_trending,
          store: storeMap.get(p.store_id),
        }));
      return sortProductsByStoreRank(mapped, storeMap).slice(0, 8);
    };

    const featuredStores = (storesRes.data || [])
      .filter((s) => storeMap.has(s.id))
      .sort(compareStoresByRank)
      .slice(0, 6);

    return {
      props: {
        newArrivals: normalize(newRes.data),
        trending: normalize(trendRes.data),
        bestsellers: normalize(bestRes.data),
        featuredStores,
        heroBanner: banners?.[0] || null,
      },
    };
  } catch (error) {
    console.error('Homepage SSR error:', error);
    return { props: { newArrivals: [], trending: [], bestsellers: [], featuredStores: [], heroBanner: null } };
  }
}
