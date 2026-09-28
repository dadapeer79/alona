// ============================================
// RETURNS & EXCHANGES PAGE
// ============================================
import Head from 'next/head';
import Link from 'next/link';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import { motion } from 'framer-motion';

const steps = [
  { step: '01', title: 'Contact Us', desc: 'Email alonahelponline@gmail.com with your Order ID and reason within 7 days of delivery.' },
  { step: '02', title: 'Approval', desc: 'We review your request and confirm eligibility within 24 hours, then arrange free pickup.' },
  { step: '03', title: 'Pickup', desc: 'Our delivery partner collects the item from your address within 2–3 business days.' },
  { step: '04', title: 'Refund / Exchange', desc: 'Once we receive and inspect the item, refund is processed in 5–7 business days or exchange is shipped.' },
];

const eligible = [
  'Item is unused and unwashed',
  'All original tags are still attached',
  'Item is in original packaging',
  'Return is within 7 days of delivery',
  'Item is not a sale/discounted product',
];

const notEligible = [
  'Items marked as "Final Sale"',
  'Items that have been worn or washed',
  'Items without original tags',
  'Requests after 7 days of delivery',
  'Items damaged due to misuse',
];

export default function ReturnsPage() {
  return (
    <>
      <Head>
        <title>Returns & Exchanges – ALONA</title>
        <meta name="description" content="Easy 7-day returns and free size exchanges on all ALONA orders." />
      </Head>
      <Navbar />
      <main className="min-h-screen bg-[#050505] pt-24 pb-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          {/* Header */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-14">
            <p className="text-neon text-xs tracking-widest mb-3">HASSLE-FREE</p>
            <h1 className="font-heading text-4xl md:text-5xl tracking-wider mb-4">Returns &amp; Exchanges</h1>
            <p className="text-white/40 text-sm max-w-md mx-auto">7-day returns. Free size exchanges. No drama.</p>
          </motion.div>

          {/* Policy highlights */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-12">
            {[
              { icon: '7', label: 'Day Return Window' },
              { icon: '↔', label: 'Free Size Exchange' },
              { icon: '₹', label: 'Full Refund' },
              { icon: '🚚', label: 'Free Pickup' },
            ].map((item) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass rounded-xl p-5 text-center"
              >
                <div className="text-neon text-3xl font-heading mb-2">{item.icon}</div>
                <p className="text-white/60 text-xs">{item.label}</p>
              </motion.div>
            ))}
          </div>

          {/* Steps */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }} className="glass rounded-2xl p-6 md:p-8 mb-8">
            <h2 className="text-xs tracking-widest uppercase text-neon mb-6">How It Works</h2>
            <div className="grid md:grid-cols-2 gap-6">
              {steps.map((s) => (
                <div key={s.step} className="flex gap-4">
                  <div className="text-neon font-heading text-2xl w-10 flex-shrink-0">{s.step}</div>
                  <div>
                    <p className="text-white font-semibold mb-1">{s.title}</p>
                    <p className="text-white/50 text-sm leading-relaxed">{s.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Eligible / Not Eligible */}
          <div className="grid md:grid-cols-2 gap-6 mb-8">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }} className="glass rounded-2xl p-6">
              <h2 className="text-xs tracking-widest uppercase text-neon mb-4">Eligible for Return</h2>
              <ul className="space-y-3">
                {eligible.map((e) => (
                  <li key={e} className="flex items-start gap-3 text-sm text-white/60">
                    <span className="text-neon mt-0.5">✓</span>{e}
                  </li>
                ))}
              </ul>
            </motion.div>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="glass rounded-2xl p-6">
              <h2 className="text-xs tracking-widest uppercase text-red-400 mb-4">Not Eligible</h2>
              <ul className="space-y-3">
                {notEligible.map((e) => (
                  <li key={e} className="flex items-start gap-3 text-sm text-white/60">
                    <span className="text-red-400 mt-0.5">✕</span>{e}
                  </li>
                ))}
              </ul>
            </motion.div>
          </div>

          {/* Refund Methods */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }} className="glass rounded-2xl p-6 md:p-8 mb-8">
            <h2 className="text-xs tracking-widest uppercase text-neon mb-4">Refund Methods</h2>
            <div className="space-y-4 text-sm text-white/60 leading-relaxed">
              <p><span className="text-white font-medium">UPI Payments:</span> Refunded directly to the UPI ID used during payment within 5–7 business days.</p>
              <p><span className="text-white font-medium">COD Orders:</span> Refunded to your bank account via NEFT/IMPS. You'll need to provide your account details when initiating the return.</p>
              <p><span className="text-white font-medium">Store Credit:</span> If you prefer, we can issue store credit with an additional 10% bonus on the refund value.</p>
            </div>
          </motion.div>

          {/* CTA */}
          <div className="text-center">
            <p className="text-white/40 text-sm mb-4">Need to start a return or have questions?</p>
            <Link href="/contact" className="inline-block px-8 py-3 gradient-neon rounded-full text-black font-semibold text-sm hover:shadow-neon transition-all">
              Contact Us
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
