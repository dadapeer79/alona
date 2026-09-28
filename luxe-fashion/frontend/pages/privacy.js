// ============================================
// PRIVACY POLICY PAGE
// ============================================
import Head from 'next/head';
import Link from 'next/link';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import { motion } from 'framer-motion';

const sections = [
  {
    title: '1. Information We Collect',
    content: `When you create an account or place an order, we collect:
• Personal details: Name, email address, phone number
• Delivery address: Street, city, state, PIN code
• Payment records: UPI transaction IDs (we do NOT store card numbers or bank details)
• Device & usage data: IP address, browser type, pages visited (for security and analytics)
• Communications: Messages you send us via the Contact form`
  },
  {
    title: '2. How We Use Your Information',
    content: `We use your information to:
• Process and fulfill your orders
• Send order confirmations, shipping updates, and OTPs via email
• Respond to your support queries
• Improve our website and product offerings
• Prevent fraud and maintain security
• Send promotional emails (only if you opted in — you can unsubscribe anytime)`
  },
  {
    title: '3. Data Storage & Security',
    content: `Your data is stored on MongoDB Atlas (cloud database hosted on AWS, Mumbai region). We implement:
• HTTPS encryption for all data in transit
• Hashed passwords (bcrypt) — we never store plain-text passwords
• JWT tokens for session authentication
• Rate limiting to prevent brute-force attacks
• No storage of sensitive payment credentials`
  },
  {
    title: '4. Sharing Your Information',
    content: `We do NOT sell or rent your data. We only share it with:
• Delivery partners (name and address for shipping purposes)
• Email service providers (to send transactional emails)
• Payment processors (UPI apps — Google Pay, PhonePe, Paytm — process payments directly; we only receive the transaction ID)

We may disclose information if required by law.`
  },
  {
    title: '5. Cookies',
    content: `We use essential cookies for:
• Keeping you logged in (authentication tokens)
• Remembering your cart and preferences

We do not use advertising or third-party tracking cookies. You can disable cookies in your browser settings, but some features may not work correctly.`
  },
  {
    title: '6. Your Rights',
    content: `You have the right to:
• Access the personal data we hold about you
• Correct inaccurate data
• Request deletion of your account and associated data
• Opt out of marketing emails at any time
• Download your order history

To exercise any of these rights, email us at alonahelponline@gmail.com.`
  },
  {
    title: '7. Data Retention',
    content: `We retain your data for as long as your account is active or as needed to provide services. Order records are kept for 3 years for accounting purposes. You may request deletion of your account and personal data at any time.`
  },
  {
    title: '8. Children\'s Privacy',
    content: `ALONA is not intended for users under 13 years of age. We do not knowingly collect personal information from children. If you believe a child has provided us with their data, please contact us immediately.`
  },
  {
    title: '9. Changes to This Policy',
    content: `We may update this Privacy Policy from time to time. Changes will be posted on this page with an updated revision date. Continued use of the website after changes constitutes acceptance of the updated policy.`
  },
  {
    title: '10. Contact',
    content: `For any privacy-related questions or requests, contact us at:
Email: alonahelponline@gmail.com
We will respond within 3 business days.`
  },
];

export default function PrivacyPage() {
  return (
    <>
      <Head>
        <title>Privacy Policy – ALONA</title>
        <meta name="description" content="ALONA Privacy Policy — how we collect, use, and protect your personal data." />
      </Head>
      <Navbar />
      <main className="min-h-screen bg-[#050505] pt-24 pb-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          {/* Header */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-12">
            <p className="text-neon text-xs tracking-widest mb-3">LEGAL</p>
            <h1 className="font-heading text-4xl md:text-5xl tracking-wider mb-3">Privacy Policy</h1>
            <p className="text-white/30 text-sm">Last updated: March 2026</p>
          </motion.div>

          {/* Intro */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }} className="glass rounded-2xl p-6 mb-8 border-l-4 border-neon">
            <p className="text-white/60 text-sm leading-relaxed">
              ALONA ("we", "us", "our") is committed to protecting your privacy. This policy explains what data we collect when you use our website and how we handle it. By using ALONA, you agree to this policy.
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
