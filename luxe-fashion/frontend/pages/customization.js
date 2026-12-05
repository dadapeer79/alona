import { useState, useEffect } from 'react';
import { NextSeo } from 'next-seo';
import { supabase } from '../lib/supabase';
import { openWhatsApp, useWhatsAppSettings } from '../lib/whatsapp';

export default function CustomizationPage() {
  const { whatsappUrl } = useWhatsAppSettings();
  const [products, setProducts] = useState([]);
  const [pricing, setPricing] = useState([]);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [form, setForm] = useState({ quantity: 1, size: '', color: '', customText: '', notes: '' });

  useEffect(() => {
    const fetchData = async () => {
      const [prodRes, priceRes, postsRes] = await Promise.all([
        supabase.from('customization_products').select('*').eq('is_active', true),
        supabase.from('customization_pricing').select('*').eq('is_active', true).order('min_quantity'),
        supabase.from('customization_posts').select('*').eq('is_published', true).order('created_at', { ascending: false })
      ]);
      if (!prodRes.error) setProducts(prodRes.data || []);
      if (!priceRes.error) setPricing(priceRes.data || []);
      if (!postsRes.error) setPosts(postsRes.data || []);
      setLoading(false);
    };
    fetchData();
  }, []);

  const getPriceForQty = (qty) => {
    const slab = pricing.find(p => qty >= p.min_quantity && (p.max_quantity === null || qty <= p.max_quantity));
    return slab ? slab.price_per_unit : null;
  };

  const unitPrice = getPriceForQty(form.quantity);
  const totalPrice = unitPrice ? unitPrice * form.quantity : null;

  const handleWhatsApp = async () => {
    if (!selectedProduct) { return; }
    let text = `*New Customization Order — ALONA LABEL*%0A%0A`;
    text += `*Product:* ${selectedProduct.name}%0A`;
    text += `*Quantity:* ${form.quantity} pcs%0A`;
    if (form.size) text += `*Sizes Required:* ${form.size}%0A`;
    if (form.color) text += `*Color:* ${form.color}%0A`;
    if (form.customText) text += `*Custom Text/Design:* ${form.customText}%0A`;
    if (unitPrice) text += `*Price per piece:* ₹${unitPrice}%0A`;
    if (totalPrice) text += `*Estimated Total:* ₹${totalPrice.toLocaleString()}%0A`;
    if (form.notes) text += `%0A*Additional Notes:* ${form.notes}%0A`;
    text += `%0AName:%0APhone:%0AAddress:%0A%0APlease confirm my order.`;
    await openWhatsApp({ encodedText: text });
  };

  const handleEnquire = async (product) => {
    let text = `*Customization Enquiry — ALONA LABEL*%0A%0A`;
    text += `Hi, I am interested in customizing: *${product.name}*%0A%0A`;
    text += `*Please fill in the details:*%0A`;
    text += `1. Quantity Required:%0A`;
    text += `2. Printing Type (Puff print / Glow / Screen print / Embroidery):%0A`;
    text += `3. Size Breakdown (S/M/L/XL):%0A`;
    text += `4. Color of T-Shirt:%0A`;
    text += `5. Custom Text or Design Description:%0A`;
    text += `6. Any other requirements:%0A`;
    await openWhatsApp({ encodedText: text });
  };

  const handlePostEnquire = async (post) => {
    let text = `*Customization Enquiry — ALONA LABEL*%0A%0A`;
    text += `Hi ALONA LABEL,%0A%0AI am interested in this customization:%0A%0A`;
    text += `*Reference:* ${post.title}%0A`;
    if (post.price) text += `*Price:* ₹${post.price}%0A`;
    text += `%0AI would like to know more about customization.`;
    await openWhatsApp({ encodedText: text });
  };

  return (
    <>
      <NextSeo title="Customization T-Shirts - ALONA LABEL" description="Design your own custom premium T-shirts with bulk pricing." />
      <div className="pt-24 min-h-screen">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">

          <div className="text-center mb-16">
            <p className="text-neon text-xs tracking-[0.4em] uppercase mb-4">Customize</p>
            <h1 className="font-heading text-5xl md:text-7xl font-bold mb-4 uppercase tracking-wide">
              Custom <span className="text-neon">T-Shirts</span>
            </h1>
            <p className="text-white/60 max-w-2xl mx-auto text-lg">
              Choose from our premium blanks, customize them with your design, and order in bulk. The more you order, the better the price.
            </p>
          </div>

          {loading ? (
            <div className="flex justify-center py-20"><div className="w-10 h-10 border-4 border-neon border-t-transparent rounded-full animate-spin" /></div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">

              {/* Products */}
              <div className="lg:col-span-2 space-y-8">
                <h2 className="font-heading text-2xl font-bold tracking-widest uppercase text-white/80">Choose Your Base</h2>
                {products.length === 0 ? (
                  <div className="text-center py-20 text-white/30">No customization products available right now. Check back soon.</div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    {products.map(product => (
                      <div key={product.id}
                        onClick={() => setSelectedProduct(product)}
                        className={`glass p-5 rounded-2xl border cursor-pointer transition-all ${selectedProduct?.id === product.id ? 'border-neon shadow-[0_0_20px_rgba(200,255,0,0.15)]' : 'border-white/5 hover:border-white/20'}`}>
                        <div className="aspect-[4/3] bg-black/50 rounded-xl overflow-hidden mb-4">
                          {product.images?.[0] ? (
                            <img src={product.images[0]} alt={product.name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-white/20">👕</div>
                          )}
                        </div>
                        <div className="flex items-center justify-between">
                          <h3 className="font-bold text-lg">{product.name}</h3>
                          {selectedProduct?.id === product.id && <span className="text-neon text-xs font-bold">SELECTED ✓</span>}
                        </div>
                        <p className="text-sm text-white/50 mt-1">{product.description}</p>
                        <button onClick={(e) => { e.stopPropagation(); handleEnquire(product); }}
                          className="mt-4 w-full py-2.5 border border-white/10 rounded-xl text-sm text-white/60 hover:text-white hover:border-neon/50 transition-all">
                          Quick Enquire on WhatsApp
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Order form - shows when a product is selected */}
                {selectedProduct && (
                  <div className="glass border border-neon/20 rounded-2xl p-6 space-y-4">
                    <h3 className="font-bold text-xl">Order: {selectedProduct.name}</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs text-white/50 uppercase tracking-wider">Quantity *</label>
                        <input type="number" min="1" value={form.quantity}
                          onChange={e => setForm(f => ({...f, quantity: parseInt(e.target.value) || 1}))}
                          className="input-alona mt-1" />
                      </div>
                      <div>
                        <label className="text-xs text-white/50 uppercase tracking-wider">Color</label>
                        <input value={form.color} onChange={e => setForm(f => ({...f, color: e.target.value}))} className="input-alona mt-1" placeholder="White, Black..." />
                      </div>
                      <div>
                        <label className="text-xs text-white/50 uppercase tracking-wider">Size Breakdown</label>
                        <input value={form.size} onChange={e => setForm(f => ({...f, size: e.target.value}))} className="input-alona mt-1" placeholder="S×2, M×5, L×3..." />
                      </div>
                      <div>
                        <label className="text-xs text-white/50 uppercase tracking-wider">Print Type</label>
                        <input value={form.customText} onChange={e => setForm(f => ({...f, customText: e.target.value}))} className="input-alona mt-1" placeholder="Puff print, Glow..." />
                      </div>
                    </div>
                    <textarea value={form.notes} onChange={e => setForm(f => ({...f, notes: e.target.value}))}
                      rows={2} className="input-alona resize-none" placeholder="Any extra requirements..." />

                    {unitPrice && (
                      <div className="bg-neon/10 border border-neon/20 rounded-xl p-4 flex justify-between items-center">
                        <div>
                          <p className="text-xs text-white/50">For {form.quantity} pcs:</p>
                          <p className="font-bold text-neon text-2xl">₹{totalPrice?.toLocaleString()}</p>
                        </div>
                        <p className="text-sm text-white/50">₹{unitPrice}/pc</p>
                      </div>
                    )}

                    <button onClick={handleWhatsApp}
                      className="w-full py-4 gradient-neon rounded-xl text-black font-bold uppercase tracking-widest hover:shadow-[0_0_25px_rgba(200,255,0,0.4)] transition-all text-base">
                      📱 Order on WhatsApp
                    </button>
                  </div>
                )}
              </div>

              {/* Pricing Sidebar */}
              <div className="glass p-8 rounded-2xl border border-white/5 h-fit sticky top-28">
                <h3 className="text-2xl font-bold mb-6 font-heading tracking-widest text-neon uppercase">Bulk Pricing</h3>
                <div className="space-y-0">
                  {pricing.length > 0 ? (
                    pricing.map((slab, i) => (
                      <div key={slab.id} className={`flex justify-between items-center py-4 ${i < pricing.length - 1 ? 'border-b border-white/10' : ''}`}>
                        <div>
                          <span className="font-bold">{slab.min_quantity}</span>
                          <span className="text-white/40"> – </span>
                          <span className="font-bold">{slab.max_quantity ?? '∞'} pcs</span>
                        </div>
                        <span className="text-neon font-bold text-lg">₹{slab.price_per_unit}/pc</span>
                      </div>
                    ))
                  ) : (
                    <p className="text-white/40 text-sm text-center py-4">Pricing slabs will be updated soon.</p>
                  )}
                </div>

                <div className="mt-8 p-4 bg-neon/10 rounded-xl border border-neon/20">
                  <p className="text-sm text-white/80 leading-relaxed text-center">
                    Need a bulk custom order?{' '}
                    {whatsappUrl ? (
                      <a href={whatsappUrl}
                        target="_blank" rel="noreferrer" className="text-neon font-bold hover:underline">
                        Chat with us on WhatsApp
                      </a>
                    ) : (
                      <button type="button" onClick={() => openWhatsApp()}
                        className="text-neon font-bold hover:underline">
                        Chat with us on WhatsApp
                      </button>
                    )}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Portfolio Section */}
          {!loading && posts.length > 0 && (
            <div className="mt-32">
              <div className="text-center mb-12">
                <h2 className="font-heading text-4xl font-bold uppercase tracking-wide">Our Past Work</h2>
                <p className="text-white/60 mt-4">Get inspired by some of our recent custom creations.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {posts.map(post => (
                  <div key={post.id} className="glass border border-white/10 rounded-2xl overflow-hidden flex flex-col hover:border-neon/30 transition-colors group">
                    <div className="aspect-[4/5] bg-white/5 relative overflow-hidden">
                      {post.image_url ? (
                        <img src={post.image_url} alt={post.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">No Image</div>
                      )}
                    </div>
                    <div className="p-6 flex-1 flex flex-col">
                      <div className="flex justify-between items-start mb-2">
                        <h3 className="font-bold text-xl leading-tight">{post.title}</h3>
                      </div>
                      {post.price && <p className="text-neon font-bold mb-3">Starting from ₹{post.price}</p>}
                      <p className="text-sm text-white/60 mb-6 flex-1">{post.description}</p>
                      
                      <button onClick={() => handlePostEnquire(post)}
                        className="w-full py-3 border border-neon/50 text-neon rounded-xl font-bold tracking-wider hover:bg-neon hover:text-black transition-all">
                        CONTACT FOR CUSTOMIZATION
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>
    </>
  );
}
