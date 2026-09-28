// ============================================
// TERMS OF SERVICE PAGE
// ============================================
import Head from 'next/head';
import Link from 'next/link';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import { motion } from 'framer-motion';

const sections = [
  {
    title: '1. Acceptance of Terms',
    content: `By accessing or using ALONA ("the Website"), you agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use our website. We reserve the right to update these terms at any time.`
  },
  {
    title: '2. Account Registration',
    content: `To purchase from ALONA, you must create an account. You agree to:
• Provide accurate and complete information
• Keep your password secure and confidential
• Notify us immediately of any unauthorized use of your account
• Be responsible for all activity that occurs under your account

You must be at least 18 years old (or have parental consent) to create an account.`
  },
  {
    title: '3. Products & Pricing',
    content: `• All prices are in Indian Rupees (₹) and inclusive of applicable taxes
• Product images are for representation purposes — slight color variations may occur due to photography and screen settings
• We reserve the right to modify prices and discontinue products at any time
• Availability of products is subject to stock and cannot be guaranteed`
  },
  {
    title: '4. Orders & Payments',
    content: `• Placing an order constitutes an offer to purchase — it is not confirmed until you receive an order confirmation email
• We accept UPI payments (Google Pay, PhonePe, Paytm, BHIM) and Cash on Delivery
• For COD orders, a ₹100 advance is required at the time of order to confirm it
• We reserve the right to cancel orders in case of pricing errors, fraud suspicion, or payment failure
• Order cancellations by the customer are only accepted within 12 hours of placing the order`
  },
  {
    title: '5. Shipping & Delivery',
    content: `• Delivery timelines are estimates and not guaranteed. Delays due to courier issues, natural events, or public holidays are beyond our control
• Risk of loss and title for products pass to you upon delivery
• You are responsible for providing an accurate delivery address — we are not liable for non-delivery due to incorrect address`
  },
  {
    title: '6. Returns & Refunds',
    content: `Returns and refunds are governed by our Returns & Exchanges Policy. Key points:
• Returns accepted within 7 days of delivery for unused, tagged items
• Sale items are non-returnable
• Refunds are processed within 5–7 business days after receiving the returned item
• See our full Returns & Exchanges Policy for complete details`
  },
  {
    title: '7. Intellectual Property',
    content: `All content on this website — including logos, designs, product images, text, and graphics — is the intellectual property of ALONA. You may not copy, reproduce, distribute, or use any content without our express written permission.`
  },
  {
    title: '8. Prohibited Uses',
    content: `You agree not to:
• Use the website for any unlawful purpose
• Attempt to gain unauthorized access to our systems
• Submit false or misleading information
• Use automated bots or scrapers on the website
• Engage in fraud, including fake orders or chargebacks`
  },
  {
    title: '9. Limitation of Liability',
    content: `To the maximum extent permitted by law, ALONA shall not be liable for any indirect, incidental, or consequential damages arising from your use of the website or products. Our maximum liability shall not exceed the amount paid for the relevant order.`
  },
  {
    title: '10. Governing Law',
    content: `These Terms of Service are governed by the laws of India. Any disputes shall be subject to the exclusive jurisdiction of the courts in Bengaluru, Karnataka, India.`
  },
  {
    title: '11. Contact',
    content: `For questions about these Terms, contact us at:
Email: alonahelponline@gmail.com`
  },
];

export default function TermsPage() {
  return (
    <>
      <Head>
        <title>Terms of Service – ALONA</title>
        <meta name="description" content="ALONA Terms of Service — rules and guidelines for using our website." />
      </Head>
      <Navbar />
      <main className="min-h-screen bg-[#050505] pt-24 pb-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          {/* Header */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-12">
            <p className="text-neon text-xs tracking-widest mb-3">LEGAL</p>
            <h1 className="font-heading text-4xl md:text-5xl tracking-wider mb-3">Terms of Service</h1>
            <p className="text-white/30 text-sm">Last updated: March 2026</p>
          </motion.div>

          {/* Intro */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }} className="glass rounded-2xl p-6 mb-8 border-l-4 border-neon">
            <p className="text-white/60 text-sm leading-relaxed">
              Please read these Terms of Service carefully before using the ALONA website. These terms govern your use of our website and the purchase of products from us.
            </p>
          </motion.div>

          {/* Sections */}
          <div className="space-y-6">
            {sections.map((sec, i) => (
              <motion.div
                key={sec.title}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 * i }}
                className="glass rounded-xl p-6"
              >
                <h2 className="text-white font-semibold mb-3">{sec.title}</h2>
                <p className="text-white/50 text-sm leading-relaxed whitespace-pre-line">{sec.content}</p>
              </motion.div>
            ))}
          </div>

          <div className="mt-10 text-center">
            <p className="text-white/30 text-sm">Questions? <Link href="/contact" className="text-neon hover:underline">Contact us</Link></p>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
