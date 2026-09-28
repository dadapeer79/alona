import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/router';
import { motion, AnimatePresence } from 'framer-motion';
import { NextSeo } from 'next-seo';
import ProductCard from '../components/product/ProductCard';
import { supabase } from '../lib/supabase';

const COLLECTIONS = ['all', 'tops', 'bottoms', 'outerwear', 'accessories'];
const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest First' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
];

export default function ShopPage() {
  const router = useRouter();
  const [products, setProducts] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    collection: 'all',
    sort: 'newest',
    minPrice: '',
    maxPrice: '',
    search: '',
    filter: '',
  });

  useEffect(() => {
    if (!router.isReady) return;
    setFilters(prev => ({
      ...prev,
      collection: router.query.collection || 'all',
      search: router.query.search || '',
      filter: router.query.filter || '',
    }));
  }, [router.isReady, router.query.collection, router.query.search, router.query.filter]);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      let query = supabase.from('products').select('*').eq('is_active', true);

      if (filters.collection !== 'all') query = query.eq('category', filters.collection);
      if (filters.filter === 'new') query = query.eq('is_new_arrival', true);
      if (filters.filter === 'sale') query = query.eq('is_on_sale', true);
      if (filters.filter === 'trending') query = query.eq('is_trending', true);

      if (filters.sort === 'price-asc') query = query.order('price', { ascending: true });
      else if (filters.sort === 'price-desc') query = query.order('price', { ascending: false });
      else query = query.order('created_at', { ascending: false });

      const { data, error } = await query;
      if (error) throw error;

      let results = data || [];

      // Client-side search filter
      if (filters.search) {
        const q = filters.search.toLowerCase();
        results = results.filter(p => p.name?.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q));
      }
      if (filters.minPrice) results = results.filter(p => (p.sale_price || p.price) >= Number(filters.minPrice));
      if (filters.maxPrice) results = results.filter(p => (p.sale_price || p.price) <= Number(filters.maxPrice));

      setProducts(results);
      setTotal(results.length);
    } catch (err) {
      console.error('Shop fetch error:', err);
    }
    setLoading(false);
  }, [filters]);

  useEffect(() => { fetchProducts(); }, [fetchProducts]);

  const updateFilter = (key, value) => setFilters(prev => ({ ...prev, [key]: value }));

  return (
    <>
      <NextSeo title="Shop - ALONA LABEL" description="Browse our premium men's streetwear collection" />
      <div className="pt-24 min-h-screen">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
          <div className="flex items-end justify-between mb-2">
            <div>
              <p className="text-neon text-xs tracking-widest uppercase mb-1">Collection</p>
              <h1 className="font-heading text-4xl font-bold">
                {filters.filter === 'new' ? 'New Arrivals' :
                 filters.filter === 'sale' ? 'Sale' :
                 filters.filter === 'trending' ? 'Trending' :
                 filters.collection !== 'all' ? filters.collection.charAt(0).toUpperCase() + filters.collection.slice(1) :
                 'All Products'}
              </h1>
              <p className="text-white/40 text-sm mt-1">{total} items found</p>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-16">
          {/* Filter bar */}
          <div className="flex flex-wrap items-center gap-3 mb-8 pb-6 border-b border-white/10">
            <div className="flex items-center gap-2 glass rounded-full px-4 py-2 flex-1 min-w-[200px] max-w-xs">
              <svg className="w-4 h-4 text-white/40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input type="text" placeholder="Search..." value={filters.search}
                onChange={e => updateFilter('search', e.target.value)}
                className="bg-transparent text-white text-sm outline-none flex-1 placeholder:text-white/30" />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {COLLECTIONS.map(cat => (
                <button key={cat} onClick={() => updateFilter('collection', cat)}
                  className={`px-4 py-2 rounded-full text-xs tracking-widest uppercase transition-all ${
                    filters.collection === cat ? 'gradient-neon text-black font-bold' : 'glass text-white/60 hover:text-white'
                  }`}>
                  {cat}
                </button>
              ))}
            </div>

            <select value={filters.sort} onChange={e => updateFilter('sort', e.target.value)}
              className="glass rounded-full px-4 py-2 text-xs text-white/70 bg-transparent outline-none cursor-pointer">
              {SORT_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value} style={{ background: '#1a1a1a' }}>{opt.label}</option>
              ))}
            </select>
          </div>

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
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 sm:gap-6">
              {products.map((product, i) => (
                <ProductCard key={product.id} product={{...product, _id: product.id}} index={i} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-24 gap-4">
              <span className="text-6xl">🔍</span>
              <p className="text-white/40">No products found</p>
              <button onClick={() => setFilters({ collection: 'all', sort: 'newest', minPrice: '', maxPrice: '', search: '', filter: '' })}
                className="text-neon hover:underline">Clear filters</button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
