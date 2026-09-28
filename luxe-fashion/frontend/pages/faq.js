// ============================================
// FAQ PAGE
// ============================================
import Head from 'next/head';
import { useState } from 'react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import { motion, AnimatePresence } from 'framer-motion';

const faqs = [
  {
    category: 'Orders & Payments',
    items: [
      {
        q: 'What payment methods do you accept?',
        a: 'We accept UPI payments (Google Pay, PhonePe, Paytm, BHIM) and Cash on Delivery (COD). For COD orders, a ₹100 advance is required via UPI at the time of placing the order.'
      },
      {
        q: 'How do I track my order?',
        a: 'Once your order is shipped, you will receive an email with tracking details. You can also visit My Orders in your account to see real-time status updates.'
      },
      {
        q: 'Can I cancel my order after placing it?',
        a: 'Orders can be cancelled within 12 hours of placing them by contacting us at alonahelponline@gmail.com. Once dispatched, cancellations are not possible.'
      },
      {
        q: 'Is my payment secure?',
        a: 'Yes. All payments are processed through official UPI apps (Google Pay, PhonePe, Paytm) which use bank-level encryption. We never store your payment credentials.'
      },
    ]
  },
  {
    category: 'Shipping & Delivery',
    items: [
      {
        q: 'How long does delivery take?',
        a: 'Standard delivery takes 5–7 business days across India. Express delivery (2–3 business days) is available at an additional charge during checkout.'
      },
      {
        q: 'Do you offer free shipping?',
        a: 'Yes! We offer free standard shipping on all orders above ₹999. Orders below ₹999 have a flat shipping fee of ₹99.'
      },
      {
        q: 'Do you ship outside India?',
        a: 'Currently we only ship within India. International shipping is coming soon — stay tuned!'
      },
      {
        q: 'What happens if my package is lost or damaged?',
        a: 'If your package is lost or arrives damaged, contact us within 48 hours of the expected delivery date with your order ID and photos. We will arrange a free replacement or full refund.'
      },
    ]
  },
  {
    category: 'Returns & Exchanges',
    items: [
      {
        q: 'What is your return policy?',
        a: 'We accept returns within 7 days of delivery for items that are unused, unwashed, and in original packaging with all tags attached. Sale items are not eligible for returns.'
      },
      {
        q: 'How do I initiate a return?',
        a: 'Email us at alonahelponline@gmail.com with your order ID and the reason for return. We will arrange a pickup and process your refund within 5–7 business days after receiving the item.'
      },
      {
        q: 'Can I exchange for a different size?',
        a: 'Yes! Size exchanges are free of charge within 7 days of delivery, subject to stock availability. Contact us with your order ID and desired size.'
      },
    ]
  },
  {
    category: 'Products & Sizing',
    items: [
      {
        q: 'How do I find my size?',
        a: 'Check our Size Guide page for detailed measurements. Each product also has a size chart in its description. When in doubt, size up — our streetwear fits slim.'
      },
      {
        q: 'Are your products authentic?',
        a: '100% yes. All ALONA products are designed and sourced in-house. What you see is what you get — no replicas, no middlemen.'
      },
      {
        q: 'How should I wash my clothes?',
        a: 'Turn garments inside out. Machine wash cold (30°C). Do not tumble dry — air dry flat. Do not iron directly on prints. Check the care label on each item.'
      },
    ]
  },
  {
    category: 'Account & Other',
    items: [
      {
        q: 'Do I need an account to order?',
        a: 'Yes, an account is required to place orders so we can track your deliveries and send you updates. Creating an account takes less than a minute with Google sign-in.'
      },
      {
        q: 'I forgot my password. What should I do?',
        a: 'Use the "Forgot Password" option on the login page to receive a reset OTP on your registered email. Alternatively, you can sign in with Google.'
      },
      {
        q: 'How can I contact support?',
        a: 'Reach us via the Contact Us page, or email directly at alonahelponline@gmail.com. We respond within 24 hours (Mon–Sat, 10am–6pm IST).'
      },
    ]
  },
];

function FAQItem({ q, a }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-white/10">
      <button
        onClick={() => setOpen(!open)}
        className="w-full text-left py-5 flex justify-between items-center gap-4 group"
      >
        <span className="text-white/80 group-hover:text-white transition-colors text-sm md:text-base font-medium">{q}</span>
        <span className={`text-neon text-xl transition-transform duration-200 flex-shrink-0 ${open ? 'rotate-45' : ''}`}>+</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <p className="text-white/50 text-sm leading-relaxed pb-5 pr-8">{a}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function FAQPage() {
  return (
    <>
      <Head>
        <title>FAQ – ALONA</title>
        <meta name="description" content="Frequently asked questions about orders, shipping, returns, and more." />
      </Head>
      <Navbar />
      <main className="min-h-screen bg-[#050505] pt-24 pb-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          {/* Header */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center mb-14"
          >
            <p className="text-neon text-xs tracking-widest mb-3">HELP CENTER</p>
            <h1 className="font-heading text-4xl md:text-5xl tracking-wider mb-4">FAQ</h1>
            <p className="text-white/40 text-sm">Can't find your answer? <a href="/contact" className="text-neon hover:underline">Contact us</a></p>
          </motion.div>

          {/* FAQ sections */}
          <div className="space-y-10">
            {faqs.map((section) => (
              <motion.div
                key={section.category}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass rounded-2xl p-6 md:p-8"
              >
                <h2 className="text-xs tracking-widest uppercase text-neon mb-4">{section.category}</h2>
                {section.items.map((item) => (
                  <FAQItem key={item.q} q={item.q} a={item.a} />
                ))}
              </motion.div>
            ))}
          </div>

          {/* Still need help */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="mt-12 text-center glass rounded-2xl p-8"
          >
            <h3 className="font-heading text-2xl mb-2">Still need help?</h3>
            <p className="text-white/40 text-sm mb-6">Our team responds within 24 hours</p>
            <a
              href="/contact"
              className="inline-block px-8 py-3 gradient-neon rounded-full text-black font-semibold text-sm hover:shadow-neon transition-all"
            >
              Contact Support
            </a>
          </motion.div>
        </div>
      </main>
      <Footer />
    </>
  );
}
