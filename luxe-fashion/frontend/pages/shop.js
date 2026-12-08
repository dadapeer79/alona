// ============================================
// NATIONWIDE MULTI-STORE SHOP (/shop)
// Backed by /api/products & /api/stores
// ============================================
import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { NextSeo } from 'next-seo';
import ProductCard from '../components/product/ProductCard';
import { productAPI, storeAPI } from '../lib/api';

const COLLECTIONS = ['all', 'tops', "Men's Tops", "Women's Tops", 'bottoms', 'outerwear', 'accessories'];
const SORT_OPTIONS = [
  { value: 'featured', label: 'Store Priority / Featured' },
  { value: 'newest', label: 'Newest First' },
  { value: 'popular', label: 'Most Popular' },
  { value: 'rating', label: 'Highest Rated' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
];

export default function ShopPage() {
  const router = useRouter();
  const [products, setProducts] = useState([]);
  const [stores, setStores] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    collection: 'all',
    store_id: 'all',
    sort: 'featured',
    minPrice: '',
    maxPrice: '',
    search: '',
    filter: '',
  });

  useEffect(() => {
    storeAPI.getAll()
      .then((res) => {
        if (res.data?.success) setStores(res.data.stores || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!router.isReady) return;
    const incomingCat =
      router.query.collection ||
      router.query.category ||
      router.query.subCategory ||
      'all';
    setFilters((prev) => ({
      ...prev,
      collection: incomingCat,
      store_id: router.query.store_id || 'all',
      search: router.query.search || '',
      filter: router.query.filter || '',
      sort: router.query.sort || prev.sort,
    }));
    setPage(1);
  }, [
    router.isReady,
    router.query.collection,
    router.query.category,
    router.query.subCategory,
    router.query.store_id,
    router.query.search,
    router.query.filter,
    router.query.sort,
  ]);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        sort: filters.sort,
        page,
        limit: 24,
      };
      if (filters.collection !== 'all') params.category = filters.collection;
      if (filters.store_id !== 'all') params.store_id = filters.store_id;
      if (filters.search.trim()) params.search = filters.search.trim();
      if (filters.minPrice) params.minPrice = filters.minPrice;
      if (filters.maxPrice) params.maxPrice = filters.maxPrice;
      if (filters.filter === 'new') params.is_new_arrival = 'true';
      if (filters.filter === 'sale') params.is_on_sale = 'true';
      if (filters.filter === 'trending') params.is_trending = 'true';
      if (filters.filter === 'bestsellers') params.is_bestseller = 'true';

      const res = await productAPI.getAll(params);
      setProducts(res.data?.products || []);
      setTotal(res.data?.total || 0);
      setTotalPages(res.data?.totalPages || 1);
    } catch (err) {
      console.error('Shop fetch error:', err);
      setProducts([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const selectedStore = stores.find((s) => s.id === filters.store_id);

  return (
    <>
      <NextSeo
        title="Shop Marketplace — ALONA LABEL"
        description="Browse official ALONA drops and curated verified apparel brands across India."
      />

      <div className="pt-24 min-h-screen">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-2">
            <div>
              <p className="text-neon text-xs tracking-widest uppercase mb-1">
                {selectedStore ? `Store: ${selectedStore.name}` : 'Multi-Store Marketplace'}
              </p>
              <h1 className="font-heading text-4xl sm:text-5xl font-bold uppercase tracking-wide">
                {filters.filter === 'new' ? 'New Arrivals' :
                 filters.filter === 'sale' ? 'Marketplace Sale' :
                 filters.filter === 'trending' ? 'Trending Drops' :
                 filters.filter === 'bestsellers' ? 'Bestsellers' :
                 filters.collection !== 'all' ? filters.collection :
                 'All Marketplace Drops'}
              </h1>
              <p className="text-white/40 text-sm mt-1">{total} verified item{total !== 1 ? 's' : ''} available</p>
            </div>

            {selectedStore?.slug && (
              <Link
                href={`/stores/${selectedStore.slug}`}
                className="text-xs uppercase tracking-widest text-neon hover:underline"
              >
                Visit {selectedStore.name} Storefront →
              </Link>
            )}
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-16">
          {/* Filter Bar */}
          <div className="glass rounded-2xl p-4 border border-white/10 mb-8 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              {/* Search */}
              <div className="flex items-center gap-2 bg-black/40 border border-white/10 rounded-full px-4 py-2 flex-1 min-w-[200px]">
                <svg className="w-4 h-4 text-white/40 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  placeholder="Search styles, fits, brands..."
                  value={filters.search}
                  onChange={(e) => updateFilter('search', e.target.value)}
                  className="bg-transparent text-white text-sm outline-none flex-1 placeholder:text-white/30"
                />
              </div>

              {/* Store filter */}
              <select
                value={filters.store_id}
                onChange={(e) => updateFilter('store_id', e.target.value)}
                className="bg-black/40 border border-white/10 rounded-full px-4 py-2 text-xs text-white/80 outline-none cursor-pointer"
              >
                <option value="all" style={{ background: '#111' }}>All Verified Stores</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id} style={{ background: '#111' }}>
                    {s.is_alona_official ? `★ ${s.name}` : s.name} {s.city ? `(${s.city})` : ''}
                  </option>
                ))}
              </select>

              {/* Price bounds */}
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="0"
                  placeholder="Min ₹"
                  value={filters.minPrice}
                  onChange={(e) => updateFilter('minPrice', e.target.value)}
                  className="w-24 bg-black/40 border border-white/10 rounded-full px-3 py-2 text-xs text-white outline-none placeholder:text-white/30"
                />
                <span className="text-white/30 text-xs">–</span>
                <input
                  type="number"
                  min="0"
                  placeholder="Max ₹"
                  value={filters.maxPrice}
                  onChange={(e) => updateFilter('maxPrice', e.target.value)}
                  className="w-24 bg-black/40 border border-white/10 rounded-full px-3 py-2 text-xs text-white outline-none placeholder:text-white/30"
                />
              </div>

              {/* Sort */}
              <select
                value={filters.sort}
                onChange={(e) => updateFilter('sort', e.target.value)}
                className="bg-black/40 border border-white/10 rounded-full px-4 py-2 text-xs text-white/80 outline-none cursor-pointer"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} style={{ background: '#111' }}>{opt.label}</option>
                ))}
              </select>
            </div>

            {/* Category & Quick Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/5">
              <div className="flex items-center gap-2 flex-wrap">
                {COLLECTIONS.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => updateFilter('collection', cat)}
                    className={`px-4 py-1.5 rounded-full text-xs tracking-widest uppercase transition-all ${
                      filters.collection === cat ? 'gradient-neon text-black font-bold' : 'bg-white/5 text-white/60 hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {[
                  { key: '', label: 'All' },
                  { key: 'new', label: 'New' },
                  { key: 'trending', label: 'Trending' },
                  { key: 'bestsellers', label: 'Bestsellers' },
                  { key: 'sale', label: 'Sale' },
                ].map((tag) => (
                  <button
                    key={tag.label}
                    onClick={() => updateFilter('filter', tag.key)}
                    className={`px-3 py-1 rounded-full text-[11px] uppercase tracking-wider border transition-colors ${
                      filters.filter === tag.key
                        ? 'border-neon text-neon bg-neon/10'
                        : 'border-white/10 text-white/40 hover:text-white'
                    }`}
                  >
                    {tag.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Product Grid */}
          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 sm:gap-6">
              {[...Array(8)].map((_, i) => (
                <div key={i} className="rounded-xl overflow-hidden">
                  <div className="skeleton aspect-[3/4] rounded-xl mb-3" />
                  <div className="skeleton h-4 rounded mb-2 w-3/4" />
                  <div className="skeleton h-4 rounded w-1/2" />
                </div>
              ))}
            </div>
          ) : products.length > 0 ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 sm:gap-6">
                {products.map((product, i) => (
                  <ProductCard key={product.id} product={{ ...product, _id: product.id }} index={i} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 mt-12">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-4 py-2 glass rounded-full text-xs text-white/70 disabled:opacity-30 hover:text-white"
                  >
                    ← Prev
                  </button>
                  <span className="text-xs text-white/50 font-mono">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-4 py-2 glass rounded-full text-xs text-white/70 disabled:opacity-30 hover:text-white"
                  >
                    Next →
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center justify-center py-24 gap-4">
              <span className="text-5xl">🔍</span>
              <p className="text-white/50 text-sm">No matching active-store products found.</p>
              <button
                onClick={() => {
                  setFilters({
                    collection: 'all',
                    store_id: 'all',
                    sort: 'newest',
                    minPrice: '',
                    maxPrice: '',
                    search: '',
                    filter: '',
                  });
                  setPage(1);
                }}
                className="text-neon text-xs uppercase tracking-widest hover:underline"
              >
                Reset All Filters
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
