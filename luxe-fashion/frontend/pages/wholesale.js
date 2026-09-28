import { useState, useEffect } from 'react';
import { NextSeo } from 'next-seo';
import { supabase } from '../lib/supabase';

export default function WholesalePage() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('all');

  useEffect(() => {
    const fetchData = async () => {
      const { data, error } = await supabase
        .from('wholesale_products')
        .select('*')
        .eq('is_active', true)
        .order('brand');
      if (!error) setProducts(data || []);
      setLoading(false);
    };
    fetchData();
  }, []);

  const brands = ['all', ...new Set(products.map(p => p.brand))];
  const filtered = products.filter(p => {
    const matchBrand = selectedBrand === 'all' || p.brand === selectedBrand;
    const matchSearch = !search || p.name?.toLowerCase().includes(search.toLowerCase()) || p.brand?.toLowerCase().includes(search.toLowerCase());
    return matchBrand && matchSearch;
  });

  const handleEnquire = (product) => {
    const number = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '917975213690';
    let text = `*Wholesale Enquiry — ALONA LABEL*%0A%0A`;
    text += `Hi, I am interested in the following wholesale product:%0A%0A`;
    text += `*Brand:* ${product.brand}%0A`;
    text += `*Product:* ${product.name}%0A`;
    text += `*Wholesale Price:* ₹${product.wholesale_price}/pc%0A`;
    text += `*MOQ Required:* ${product.moq} pcs%0A%0A`;
    text += `*Please fill in your details:*%0A`;
    text += `Business Name:%0A`;
    text += `Contact Person:%0A`;
    text += `Phone:%0A`;
    text += `Location/City:%0A`;
    text += `Quantity Required:%0A`;
    text += `Additional Requirements:%0A%0A`;
    text += `Please confirm availability and pricing.`;
    window.open(`https://wa.me/${number}?text=${text}`, '_blank');
  };

  return (
    <>
      <NextSeo title="Wholesale & Multi-Brand - ALONA LABEL" description="Premium multi-brand wholesale clothing at competitive prices." />
      <div className="pt-24 min-h-screen">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">

          <div className="text-center mb-12">
            <p className="text-neon text-xs tracking-[0.4em] uppercase mb-4">For Retailers</p>
            <h1 className="font-heading text-5xl md:text-7xl font-bold mb-4 uppercase tracking-wide">
              Wholesale <span className="text-neon">&</span> Multi-Brand
            </h1>
            <p className="text-white/60 max-w-2xl mx-auto text-lg">
              Stock your store with premium brands at competitive wholesale prices. Minimum order quantities apply.
            </p>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap gap-3 mb-8 items-center">
            <div className="flex items-center gap-2 glass rounded-full px-4 py-2 flex-1 min-w-[200px] max-w-xs">
              <svg className="w-4 h-4 text-white/40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input type="text" placeholder="Search brand or product..." value={search}
                onChange={e => setSearch(e.target.value)}
                className="bg-transparent text-white text-sm outline-none flex-1 placeholder:text-white/30" />
            </div>
            <div className="flex gap-2 flex-wrap">
              {brands.map(brand => (
                <button key={brand} onClick={() => setSelectedBrand(brand)}
                  className={`px-4 py-2 rounded-full text-xs tracking-wider uppercase transition-all ${
                    selectedBrand === brand ? 'gradient-neon text-black font-bold' : 'glass text-white/60 hover:text-white'
                  }`}>
                  {brand}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[...Array(8)].map((_, i) => <div key={i} className="skeleton rounded-2xl h-80" />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20 text-white/30">
              <p className="text-5xl mb-4">📦</p>
              No wholesale products available right now.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {filtered.map(product => (
                <div key={product.id} className="glass p-5 rounded-2xl border border-white/5 flex flex-col group hover:border-white/15 transition-all">
                  <div className="aspect-square bg-black/50 rounded-xl overflow-hidden mb-4 relative">
                    {product.images?.[0] ? (
                      <img src={product.images[0]} alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-4xl text-white/10">📦</div>
                    )}
                    <div className="absolute top-3 left-3 bg-black/80 backdrop-blur text-neon text-[10px] uppercase font-bold tracking-widest px-3 py-1 rounded-full border border-neon/20">
                      {product.brand}
                    </div>
                  </div>
                  <h3 className="font-bold text-lg mb-1 leading-tight">{product.name}</h3>
                  {product.description && <p className="text-xs text-white/40 mb-4 line-clamp-2 flex-1">{product.description}</p>}

                  <div className="mt-auto pt-4 border-t border-white/10 flex justify-between items-end mb-4">
                    <div>
                      <p className="text-[10px] text-white/40 uppercase tracking-widest">Wholesale Price</p>
                      <p className="font-bold text-xl text-neon">₹{product.wholesale_price}</p>
                      <p className="text-[10px] text-white/30">per piece</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-white/40 uppercase tracking-widest">Min Order</p>
                      <p className="font-bold text-lg">{product.moq}</p>
                      <p className="text-[10px] text-white/30">pieces</p>
                    </div>
                  </div>

                  <button onClick={() => handleEnquire(product)}
                    className="w-full py-3 bg-white/5 hover:bg-neon hover:text-black font-bold uppercase tracking-widest text-xs rounded-xl transition-all">
                    📱 Enquire on WhatsApp
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
