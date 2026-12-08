// ============================================
// FOOTER - Elegant brand footer
// ============================================
import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { newsletterAPI } from '../../lib/api';

export default function Footer() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubscribe = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error('Enter your email');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await newsletterAPI.subscribe(email.trim());
      toast.success(data.message || 'Subscribed!');
      setEmail('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Subscription failed');
    }
    setSubmitting(false);
  };

  return (
    <footer className="bg-[#050505] border-t border-white/5 mt-20">
      {/* Top section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 grid grid-cols-1 md:grid-cols-4 gap-12">

        {/* Brand */}
        <div className="md:col-span-1">
          <h2 className="font-heading text-3xl tracking-[0.25em] mb-2">ALONA</h2>
          <p className="text-neon text-sm font-semibold mb-3">Fresh Fit — Served Hot</p>
          <p className="text-white/40 text-sm leading-relaxed mb-6">
            Premium men's streetwear. No rules. No limits. Just heat.
          </p>
          {/* Social links */}
          <div className="flex gap-4">
            {['instagram', 'facebook', 'twitter', 'youtube'].map(s => (
              <a key={s} href="#" className="w-9 h-9 glass rounded-full flex items-center justify-center text-white/40 hover:text-neon hover:border-neon/30 transition-colors">
                <span className="text-xs capitalize">{s[0].toUpperCase()}</span>
              </a>
            ))}
          </div>
        </div>

        {/* Shop */}
        <div>
          <h4 className="text-xs tracking-widest uppercase text-white/60 mb-5">Marketplace</h4>
          <ul className="space-y-3">
            {[
              { label: 'Shop All Drops', href: '/shop?sort=newest' },
              { label: 'Explore Stores', href: '/stores' },
              { label: 'ALONA Official', href: '/stores/alona-label' },
              { label: 'Wholesale Catalog', href: '/wholesale' },
              { label: 'Custom Printing', href: '/customization' },
              { label: 'Sale', href: '/shop?filter=sale' },
            ].map(s => (
              <li key={s.label}>
                <Link href={s.href} className="text-white/40 hover:text-white text-sm transition-colors">
                  {s.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {/* Help */}
        <div>
          <h4 className="text-xs tracking-widest uppercase text-white/60 mb-5">Partner & Help</h4>
          <ul className="space-y-3">
            {[
              { label: 'Become a Seller', href: '/become-a-seller' },
              { label: 'Returns & Exchanges', href: '/returns' },
              { label: 'Shipping Info', href: '/shipping' },
              { label: 'Size Guide', href: '/size-guide' },
              { label: 'Contact Us', href: '/contact' },
              { label: 'FAQ', href: '/faq' },
            ].map(link => (
              <li key={link.href}>
                <Link href={link.href} className="text-white/40 hover:text-white text-sm transition-colors">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {/* Newsletter */}
        <div>
          <h4 className="text-xs tracking-widest uppercase text-white/60 mb-5">Stay in the loop</h4>
          <p className="text-white/40 text-sm mb-4">Get exclusive drops, early access, and 10% off your first order.</p>
          <form className="flex gap-2" onSubmit={handleSubscribe}>
            <input
              type="email"
              placeholder="your@email.com"
              className="input-alona text-sm flex-1"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button type="submit" disabled={submitting} className="px-4 py-3 gradient-neon rounded-lg text-black text-sm font-semibold hover:shadow-neon transition-all disabled:opacity-50">
              →
            </button>
          </form>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="border-t border-white/5 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-white/25 text-xs">
            © {new Date().getFullYear()} ALONA. All rights reserved.
          </p>
          <div className="flex gap-6 text-xs text-white/25">
            <Link href="/privacy" className="hover:text-white/50 transition-colors">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-white/50 transition-colors">Terms of Service</Link>
          </div>
          {/* Payment icons */}
          <div className="flex gap-3 text-xs text-white/25">
            <span className="glass rounded px-2 py-1">UPI</span>
            <span className="glass rounded px-2 py-1">GPay</span>
            <span className="glass rounded px-2 py-1">PhonePe</span>
            <span className="glass rounded px-2 py-1">Paytm</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
