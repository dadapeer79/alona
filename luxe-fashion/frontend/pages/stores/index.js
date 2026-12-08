// ============================================
// VERIFIED STORE DIRECTORY (/stores)
// ============================================
import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { NextSeo } from 'next-seo';
import { motion } from 'framer-motion';
import { storeAPI } from '../../lib/api';

export default function StoresDirectoryPage() {
  const [stores, setStores] = useState([]);
  const [cities, setCities] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [filters, setFilters] = useState({
    search: '',
    city: 'all',
    sort: 'featured',
    officialOnly: false,
  });

  const fetchStores = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        sort: filters.sort,
        ...(filters.search.trim() ? { search: filters.search.trim() } : {}),
        ...(filters.city !== 'all' ? { city: filters.city } : {}),
        ...(filters.officialOnly ? { official: 'true' } : {}),
      };
      const res = await storeAPI.getAll(params);
      if (res.data?.success) {
        setStores(res.data.stores || []);
        setCities(res.data.cities || []);
        setLocations(res.data.locations || []);
      } else {
        setStores([]);
        setError(res.data?.message || 'Unable to load store directory');
      }
    } catch (err) {
      setStores([]);
      setError(err.response?.data?.message || 'Store directory is currently unavailable.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchStores();
  }, [fetchStores]);

  return (
    <>
      <NextSeo
        title="Verified Stores & Streetwear Labels Across India — ALONA LABEL"
        description="Discover ALONA Official Drops and verified independent apparel stores across India."
      />

      <div className="pt-24 min-h-screen">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-neon text-xs tracking-[0.4em] uppercase mb-2">Nationwide Marketplace</p>
              <h1 className="font-heading text-5xl sm:text-6xl font-bold tracking-wide uppercase">
                Verified <span className="text-neon">Stores</span>
              </h1>
              <p className="text-white/50 text-sm sm:text-base mt-2 max-w-2xl">
                Browse ALONA Official releases alongside vetted streetwear boutiques, custom print labs, and wholesale partners across India.
              </p>
            </div>

            <Link
              href="/become-a-seller"
              className="gradient-neon text-black font-bold text-xs tracking-widest uppercase px-6 py-3.5 rounded-none inline-flex items-center justify-center hover:shadow-[0_0_25px_rgba(200,255,0,0.35)] transition-all whitespace-nowrap"
            >
              Open Your Store →
            </Link>
          </div>

          {/* Search & Filter Controls */}
          <div className="glass rounded-2xl p-4 sm:p-5 border border-white/10 mb-8 space-y-4">
            <div className="flex flex-wrap gap-3 items-center">
              <div className="flex items-center gap-2 bg-black/40 border border-white/10 rounded-full px-4 py-2.5 flex-1 min-w-[220px]">
                <svg className="w-4 h-4 text-neon flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  placeholder="Search store name, city, state or category..."
                  value={filters.search}
                  onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
                  className="bg-transparent text-white text-sm outline-none flex-1 placeholder:text-white/30"
                />
              </div>

              <select
                value={filters.city}
                onChange={(e) => setFilters((prev) => ({ ...prev, city: e.target.value }))}
                className="bg-black/40 border border-white/10 rounded-full px-4 py-2.5 text-xs text-white/80 outline-none cursor-pointer"
              >
                <option value="all" style={{ background: '#111' }}>All Cities ({cities.length || 0})</option>
                {cities.map((c) => (
                  <option key={c} value={c} style={{ background: '#111' }}>{c}</option>
                ))}
              </select>

              <select
                value={filters.sort}
                onChange={(e) => setFilters((prev) => ({ ...prev, sort: e.target.value }))}
                className="bg-black/40 border border-white/10 rounded-full px-4 py-2.5 text-xs text-white/80 outline-none cursor-pointer"
              >
                <option value="featured" style={{ background: '#111' }}>Featured & Official</option>
                <option value="products" style={{ background: '#111' }}>Most Listings</option>
                <option value="name" style={{ background: '#111' }}>Alphabetical (A–Z)</option>
              </select>

              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, officialOnly: !prev.officialOnly }))}
                className={`px-4 py-2.5 rounded-full text-xs uppercase tracking-wider transition-all border ${
                  filters.officialOnly
                    ? 'bg-neon/15 border-neon text-neon font-semibold'
                    : 'border-white/10 text-white/60 hover:text-white'
                }`}
              >
                ★ ALONA Official
              </button>
            </div>

            {locations.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-white/5">
                <span className="text-[11px] uppercase tracking-widest text-white/40 mr-1">Hubs:</span>
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, city: 'all' }))}
                  className={`px-3 py-1 rounded-full text-[11px] transition-colors ${
                    filters.city === 'all' ? 'bg-white/15 text-white' : 'text-white/40 hover:text-white'
                  }`}
                >
                  All India
                </button>
                {locations.slice(0, 10).map((loc) => (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => setFilters((prev) => ({ ...prev, city: loc.city }))}
                    className={`px-3 py-1 rounded-full text-[11px] transition-colors ${
                      filters.city.toLowerCase() === loc.city.toLowerCase()
                        ? 'bg-neon/20 text-neon border border-neon/40'
                        : 'bg-white/5 text-white/50 hover:text-white'
                    }`}
                  >
                    {loc.city}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Stores Grid */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="skeleton rounded-2xl h-64" />
              ))}
            </div>
          ) : error ? (
            <div className="glass rounded-2xl p-12 text-center border border-white/10">
              <p className="text-white/60 text-sm mb-3">{error}</p>
              <button onClick={fetchStores} className="text-neon text-xs uppercase tracking-widest hover:underline">
                Retry
              </button>
            </div>
          ) : stores.length === 0 ? (
            <div className="glass rounded-2xl p-14 text-center border border-white/10">
              <p className="text-4xl mb-3">🏪</p>
              <p className="text-white/60 text-sm mb-4">No active verified stores match your selected filters.</p>
              <button
                type="button"
                onClick={() => setFilters({ search: '', city: 'all', sort: 'featured', officialOnly: false })}
                className="text-neon text-xs uppercase tracking-widest hover:underline"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {stores.map((store, idx) => (
                <motion.div
                  key={store.id}
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx, 6) * 0.05 }}
                >
                  <Link
                    href={`/stores/${store.slug}`}
                    className={`group block glass rounded-2xl overflow-hidden border transition-all h-full flex flex-col ${
                      store.is_alona_official
                        ? 'border-neon/35 hover:border-neon'
                        : 'border-white/10 hover:border-white/30'
                    }`}
                  >
                    {/* Banner */}
                    <div className="relative h-32 bg-gradient-to-br from-[#161616] to-[#080808] overflow-hidden">
                      {store.banner_url ? (
                        <img src={store.banner_url} alt={store.name} className="w-full h-full object-cover opacity-75 group-hover:scale-105 transition-transform duration-500" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <span className="font-heading text-4xl tracking-[0.25em] text-white/10">{store.name}</span>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0b] via-black/30 to-transparent" />

                      {/* Badges */}
                      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                        {store.is_alona_official && (
                          <span className="bg-neon text-black text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                            ★ Official Flagship
                          </span>
                        )}
                        {store.is_verified && !store.is_alona_official && (
                          <span className="bg-black/80 text-neon border border-neon/30 text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                            ✓ Verified Seller
                          </span>
                        )}
                        {store.is_featured && !store.is_alona_official && (
                          <span className="bg-white/10 backdrop-blur text-white text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                            Featured
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Store Details */}
                    <div className="p-5 flex-1 flex flex-col">
                      <div className="flex items-start gap-3 mb-3">
                        <div className="w-12 h-12 rounded-xl bg-black border border-white/15 overflow-hidden flex-shrink-0 flex items-center justify-center">
                          {store.logo_url ? (
                            <img src={store.logo_url} alt={store.name} className="w-full h-full object-cover" />
                          ) : (
                            <span className="font-heading text-lg text-neon">{store.name?.slice(0, 2)}</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h2 className="font-heading text-2xl tracking-wide text-white group-hover:text-neon transition-colors truncate">
                            {store.name}
                          </h2>
                          <p className="text-xs text-white/40 truncate">
                            {[store.city, store.state].filter(Boolean).join(', ') || 'Pan-India Shipping'} • {store.store_code}
                          </p>
                        </div>
                      </div>

                      {store.description && (
                        <p className="text-xs text-white/55 line-clamp-2 mb-4">{store.description}</p>
                      )}

                      {store.categories?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-4">
                          {store.categories.slice(0, 3).map((cat) => (
                            <span key={cat} className="text-[10px] px-2.5 py-0.5 rounded-full bg-white/5 text-white/60">
                              {cat}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-auto pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-3 text-white/50">
                          <span>{store.product_count} Retail</span>
                          {store.wholesale_count > 0 && <span>• {store.wholesale_count} Wholesale</span>}
                          {store.customization_count > 0 && <span>• Custom Print</span>}
                        </div>
                        <span className="text-neon font-semibold group-hover:translate-x-1 transition-transform">Visit →</span>
                      </div>
                    </div>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}

          {/* Seller Onboarding CTA */}
          <div className="mt-16 glass rounded-2xl border border-neon/20 p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <p className="text-neon text-xs uppercase tracking-[0.35em] mb-2">Partner With Us</p>
              <h2 className="font-heading text-3xl sm:text-4xl text-white">Launch your clothing label on ALONA</h2>
              <p className="text-white/55 text-sm mt-2 max-w-xl">
                Independent streetwear brands, regional boutiques, wholesalers, and custom apparel workshops across India can apply in under 2 minutes.
              </p>
            </div>
            <Link
              href="/become-a-seller"
              className="px-7 py-3.5 gradient-neon text-black text-xs font-bold uppercase tracking-widest hover:shadow-[0_0_25px_rgba(200,255,0,0.4)] transition-all whitespace-nowrap"
            >
              Apply as Seller →
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
