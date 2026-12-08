// ============================================
// NAVBAR - Premium navigation with glassmorphism
// ============================================
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuthStore, useCartStore, useWishlistStore, useUIStore } from '../../lib/store';
import { searchAPI } from '../../lib/api';

// ALONA — Nationwide Multi-Store Marketplace Navigation
const navLinks = [
  { label: 'Shop', href: '/shop' },
  { label: 'Stores', href: '/stores' },
  { label: 'Customization', href: '/customization', accent: true },
  { label: 'Wholesale', href: '/wholesale' },
  { label: 'Sale', href: '/shop?filter=sale', accent: true },
  { label: 'Sell With Us', href: '/become-a-seller' },
  { label: 'Help', href: '/contact' },
];

export default function Navbar() {
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);
  const { user, logout } = useAuthStore();
  const totalItems = useCartStore(s => s.getTotalItems());
  const wishlistCount = useWishlistStore(s => s.items.length);
  const { toggleCart, openSearch, isSearchOpen, closeSearch, isMobileMenuOpen, openMobileMenu, closeMobileMenu } = useUIStore();

  useEffect(() => { setMounted(true); }, []);

  // Debounced nationwide search in Search Overlay
  useEffect(() => {
    if (!isSearchOpen) return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults(null);
      setSearchLoading(false);
      return;
    }

    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const res = await searchAPI.search({ q, limit: 6 });
        if (res.data?.success) {
          setSearchResults(res.data);
        }
      } catch {
        setSearchResults(null);
      } finally {
        setSearchLoading(false);
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [searchQuery, isSearchOpen]);

  // Close profile dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Detect scroll for navbar styling
  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 60);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <>
      <motion.nav
        className={`w-full transition-all duration-500 ${
          scrolled
            ? 'bg-black/90 backdrop-blur-xl border-b border-white/10 py-3'
            : 'bg-black/45 backdrop-blur-sm py-3.5 sm:py-4'
        }`}
        initial={{ y: -100 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 flex items-center justify-between">

          {/* Mobile menu button */}
          <button
            onClick={openMobileMenu}
            className="lg:hidden p-2 text-white/70 hover:text-white transition-colors"
            aria-label="Open navigation menu"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          {/* Logo */}
          <Link href="/" className="font-heading text-xl sm:text-2xl tracking-[0.2em] sm:tracking-[0.25em] font-bold text-white hover:text-neon transition-colors">
            ALONA
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-6">
            {navLinks.map(link => (
              <Link
                key={link.href}
                href={link.href}
                className={`tracking-widest uppercase transition-colors hover:text-white font-medium whitespace-nowrap ${
                  link.admin ? 'text-[10px] text-white/30' : link.accent ? 'text-xs xl:text-sm text-neon hover:text-neon' : 'text-xs xl:text-sm text-white/80'
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* Right Icons */}
          <div className="flex items-center gap-1.5 sm:gap-4">
            {/* Search */}
            <button
              onClick={openSearch}
              aria-label="Open search"
              className="p-2 text-white/70 hover:text-white transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </button>

            {/* Wishlist */}
            <Link href="/wishlist" aria-label="Wishlist" className="relative p-2 text-white/70 hover:text-white transition-colors">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
              </svg>
              {mounted && wishlistCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-neon text-black text-xs rounded-full flex items-center justify-center font-bold">
                  {wishlistCount}
                </span>
              )}
            </Link>

            {/* Cart */}
            <button
              onClick={toggleCart}
              aria-label="Open cart"
              className="relative p-2 text-white/70 hover:text-white transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
              </svg>
              {mounted && totalItems > 0 && (
                <motion.span
                  key={totalItems}
                  initial={{ scale: 1.5 }}
                  animate={{ scale: 1 }}
                  className="absolute -top-1 -right-1 w-4 h-4 bg-neon text-black text-xs rounded-full flex items-center justify-center font-bold"
                >
                  {totalItems}
                </motion.span>
              )}
            </button>

            {/* User */}
            {user ? (
              <div className="relative" ref={profileRef}>
                <button className="flex items-center gap-2" onClick={() => setProfileOpen(o => !o)}>
                  <img
                    src={user.avatar || '/images/default-avatar.png'}
                    alt={user.name}
                    className="w-8 h-8 rounded-full object-cover border border-neon/30"
                  />
                </button>
                {/* Dropdown */}
                <AnimatePresence>
                  {profileOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.95 }}
                      transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
                      className="absolute right-0 top-full mt-2 w-48 glass-dark rounded-xl overflow-hidden z-50"
                    >
                      <div className="p-3 border-b border-white/10">
                        <p className="text-sm font-medium text-white">{user.name}</p>
                        <p className="text-xs text-white/40">{user.email || user.phone}</p>
                      </div>
                      <Link href="/profile" onClick={() => setProfileOpen(false)} className="block px-4 py-3 text-sm text-white/70 hover:text-white hover:bg-white/5 transition-colors">
                        My Profile
                      </Link>
                      {user.role === 'admin' && (
                        <Link href="/admin" onClick={() => setProfileOpen(false)} className="block px-4 py-3 text-sm text-neon hover:bg-neon/10 transition-colors">
                          Admin Dashboard
                        </Link>
                      )}
                      <button
                        onClick={() => { setProfileOpen(false); logout(); }}
                        className="w-full text-left px-4 py-3 text-sm text-red-400 hover:bg-red-500/10 transition-colors"
                      >
                        Logout
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : null}
          </div>
        </div>
      </motion.nav>

      {/* Search Overlay — Nationwide Marketplace Search */}
      <AnimatePresence>
        {isSearchOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-xl flex items-start justify-center pt-20 sm:pt-28 px-4 overflow-y-auto"
            onClick={closeSearch}
          >
            <motion.div
              initial={{ scale: 0.94, y: -20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.94, y: -20 }}
              className="w-full max-w-2xl pb-12"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center gap-4 glass rounded-2xl p-4 border border-white/15">
                <svg className="w-6 h-6 text-neon flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  autoFocus
                  type="text"
                  placeholder="Search stores, cities, streetwear, fabrics across India..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && searchQuery.trim()) {
                      router.push(`/shop?search=${encodeURIComponent(searchQuery.trim())}`);
                      closeSearch();
                    }
                    if (e.key === 'Escape') closeSearch();
                  }}
                  className="flex-1 bg-transparent text-white text-base sm:text-lg outline-none placeholder:text-white/30"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      router.push(`/shop?search=${encodeURIComponent(searchQuery.trim())}`);
                      closeSearch();
                    }}
                    className="px-3 py-1 bg-neon text-black text-xs font-bold rounded-lg uppercase tracking-wider"
                  >
                    Search
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeSearch}
                  className="text-xs text-white/40 hover:text-white border border-white/10 rounded px-2 py-1"
                >
                  ESC
                </button>
              </div>

              {/* Instant Live Marketplace Results */}
              {searchQuery.trim().length >= 2 && (
                <div className="mt-3 glass rounded-2xl border border-white/10 overflow-hidden">
                  {searchLoading ? (
                    <div className="p-6 text-center text-sm text-white/50">Searching verified stores & catalog...</div>
                  ) : searchResults ? (
                    <div className="divide-y divide-white/10">
                      {searchResults.stores?.length > 0 && (
                        <div className="p-4">
                          <p className="text-[11px] uppercase tracking-widest text-neon mb-2.5">Verified Stores ({searchResults.stores.length})</p>
                          <div className="grid sm:grid-cols-2 gap-2">
                            {searchResults.stores.slice(0, 4).map((store) => (
                              <Link
                                key={store.id}
                                href={`/stores/${store.slug}`}
                                onClick={closeSearch}
                                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/5 hover:bg-white/10 transition-colors"
                              >
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-white truncate">{store.name}</p>
                                  <p className="text-xs text-white/40 truncate">
                                    {[store.city, store.state].filter(Boolean).join(', ') || 'India'}
                                  </p>
                                </div>
                                {store.is_alona_official ? (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-neon/20 text-neon font-semibold">OFFICIAL</span>
                                ) : store.is_verified ? (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-white/70">VERIFIED</span>
                                ) : null}
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}

                      {searchResults.products?.length > 0 && (
                        <div className="p-4">
                          <p className="text-[11px] uppercase tracking-widest text-white/50 mb-2.5">Products Across Marketplace</p>
                          <div className="space-y-2">
                            {searchResults.products.slice(0, 5).map((prod) => {
                              const thumbRaw = Array.isArray(prod.images) ? prod.images[0] : null;
                              const thumbUrl = typeof thumbRaw === 'string' ? thumbRaw : (thumbRaw?.url || thumbRaw?.publicUrl || null);
                              return (
                                <Link
                                  key={prod.id}
                                  href={`/product/${prod.slug}`}
                                  onClick={closeSearch}
                                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white/5 hover:bg-white/10 transition-colors"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    {thumbUrl ? (
                                      <img
                                        src={thumbUrl}
                                        alt={prod.name}
                                        className="w-10 h-10 rounded-lg object-cover border border-white/10 flex-shrink-0"
                                      />
                                    ) : (
                                      <div className="w-10 h-10 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-[10px] text-white/30 flex-shrink-0">
                                        IMG
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <p className="text-sm font-medium text-white truncate">{prod.name}</p>
                                      <p className="text-xs text-white/40 truncate">
                                        {prod.store?.name || 'ALONA LABEL'} {prod.category ? `• ${prod.category}` : ''}
                                      </p>
                                    </div>
                                  </div>
                                  <span className="text-sm font-semibold text-neon flex-shrink-0">
                                    ₹{Number(prod.sale_price || prod.price || 0).toLocaleString()}
                                  </span>
                                </Link>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {!searchResults.stores?.length && !searchResults.products?.length && (
                        <div className="p-6 text-center text-sm text-white/40">
                          No matching verified stores or products found for &ldquo;{searchQuery}&rdquo;.
                        </div>
                      )}

                      <div className="p-3 bg-white/[0.02] flex justify-between items-center text-xs">
                        <Link
                          href={`/stores?search=${encodeURIComponent(searchQuery.trim())}`}
                          onClick={closeSearch}
                          className="text-white/60 hover:text-white"
                        >
                          Search in Store Directory →
                        </Link>
                        <Link
                          href={`/shop?search=${encodeURIComponent(searchQuery.trim())}`}
                          onClick={closeSearch}
                          className="text-neon font-semibold hover:underline"
                        >
                          View all in Shop →
                        </Link>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Menu */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '0%' }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed inset-y-0 left-0 z-[70] w-80 bg-black border-r border-white/10 flex flex-col"
          >
            <div className="flex items-center justify-between p-6 border-b border-white/10">
              <span className="font-heading text-xl tracking-[0.25em]">ALONA</span>
              <button onClick={closeMobileMenu} className="p-2 text-white/60 hover:text-white">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <nav className="flex-1 p-6 space-y-1">
              {navLinks.map(link => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={closeMobileMenu}
                  className={`block py-3 text-lg tracking-wider uppercase transition-colors ${
                    link.accent ? 'text-neon' : 'text-white/70 hover:text-white'
                  }`}
                >
                  {link.label}
                </Link>
              ))}

            </nav>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile menu backdrop */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[65] bg-black/50"
            onClick={closeMobileMenu}
          />
        )}
      </AnimatePresence>
    </>
  );
}
