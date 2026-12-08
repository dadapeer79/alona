// ============================================
// SHIPPING INFO PAGE
// ============================================
import Head from 'next/head';
import Link from 'next/link';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import { motion } from 'framer-motion';

const shippingOptions = [
  {
    name: 'Standard Delivery',
    time: '5–7 Business Days',
    cost: 'FREE on orders ₹999+',
    costAlt: '₹99 for orders below ₹999',
    note: 'Available across all serviceable PIN codes in India.',
  },
  {
    name: 'Express Delivery',
    time: '2–3 Business Days',
    cost: '₹149 flat',
    costAlt: null,
    note: 'Available in major metro cities: Mumbai, Delhi, Bengaluru, Chennai, Hyderabad, Pune, Kolkata.',
  },
];

const timeline = [
  { icon: '📦', title: 'Order Placed', desc: 'You receive an email confirmation immediately.' },
  { icon: '🔍', title: 'Processing', desc: 'We verify your payment and pack your order (1–2 business days).' },
  { icon: '🚚', title: 'Dispatched', desc: 'Your order is handed to the courier. You get a tracking link via email.' },
  { icon: '🏠', title: 'Delivered', desc: 'Package arrives at your doorstep. Sign and enjoy!' },
];

export default function ShippingPage() {
  return (
    <>
      <Head>
        <title>Shipping Info – ALONA</title>
        <meta name="description" content="Shipping options, delivery times, and tracking information for ALONA orders." />
      </Head>
      <Navbar />
      <main className="min-h-screen bg-[#050505] pt-24 pb-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          {/* Header */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-14">
            <p className="text-neon text-xs tracking-widest mb-3">FAST &amp; RELIABLE</p>
            <h1 className="font-heading text-4xl md:text-5xl tracking-wider mb-4">Shipping Info</h1>
            <p className="text-white/40 text-sm">Pan-India delivery. Free shipping above ₹999.</p>
          </motion.div>

          {/* Shipping options */}
          <div className="grid md:grid-cols-2 gap-6 mb-10">
            {shippingOptions.map((opt, i) => (
              <motion.div
                key={opt.name}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                className="glass rounded-2xl p-6"
              >
                <h2 className="font-heading text-lg tracking-wider mb-1">{opt.name}</h2>
                <div className="inline-block bg-neon/10 text-neon text-xs px-3 py-1 rounded-full mb-4">{opt.time}</div>
                <p className="text-white font-medium text-sm mb-1">{opt.cost}</p>
                {opt.costAlt && <p className="text-white/40 text-xs mb-3">{opt.costAlt}</p>}
                <p className="text-white/50 text-xs leading-relaxed border-t border-white/10 pt-3 mt-3">{opt.note}</p>
              </motion.div>
            ))}
          </div>

          {/* Delivery Timeline */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="glass rounded-2xl p-6 md:p-8 mb-8">
            <h2 className="text-xs tracking-widest uppercase text-neon mb-6">Delivery Timeline</h2>
            <div className="space-y-0">
              {timeline.map((step, i) => (
                <div key={step.title} className="flex gap-4 relative">
                  <div className="flex flex-col items-center">
                    <div className="w-10 h-10 glass rounded-full flex items-center justify-center text-lg z-10">{step.icon}</div>
                    {i < timeline.length - 1 && <div className="w-px bg-white/10 flex-1 my-1" style={{ minHeight: '32px' }}></div>}
                  </div>
                  <div className="pb-6">
                    <p className="text-white font-semibold mb-1">{step.title}</p>
                    <p className="text-white/50 text-sm">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Important Notes */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }} className="glass rounded-2xl p-6 md:p-8 mb-8">
            <h2 className="text-xs tracking-widest uppercase text-neon mb-4">Important Notes</h2>
            <ul className="space-y-3 text-sm text-white/60 leading-relaxed">
              <li className="flex gap-3"><span className="text-neon">•</span> Orders placed before 12 PM IST are processed the same business day.</li>
              <li className="flex gap-3"><span className="text-neon">•</span> Business days are Mon–Sat, excluding public holidays.</li>
              <li className="flex gap-3"><span className="text-neon">•</span> Delivery to remote areas (Northeast, J&amp;K, Andaman) may take an additional 2–3 days.</li>
              <li className="flex gap-3"><span className="text-neon">•</span> We currently ship within India only. International shipping is coming soon.</li>
              <li className="flex gap-3"><span className="text-neon">•</span> If no one is available at delivery, 3 attempts will be made before the package returns to us.</li>
              <li className="flex gap-3"><span className="text-neon">•</span> In case of failed delivery, we will contact you to reschedule.</li>
            </ul>
          </motion.div>

          {/* Tracking */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="glass rounded-2xl p-6 md:p-8 mb-10">
            <h2 className="text-xs tracking-widest uppercase text-neon mb-4">Order Updates via WhatsApp</h2>
            <p className="text-white/50 text-sm leading-relaxed mb-4">
              Orders are placed and confirmed directly with our team on WhatsApp. Once dispatched, our team shares live tracking details directly in your WhatsApp chat.
            </p>
            <Link href="/contact" className="inline-block px-6 py-2.5 glass rounded-full text-white/70 hover:text-white text-sm transition-colors border border-white/10 hover:border-neon/30">
              Need Help? Contact Support →
            </Link>
          </motion.div>

          <div className="text-center">
            <p className="text-white/30 text-sm">Questions about your shipment? <Link href="/contact" className="text-neon hover:underline">Contact us</Link></p>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
