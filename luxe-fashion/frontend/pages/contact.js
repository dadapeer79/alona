// ============================================
// CONTACT US PAGE - Sends message to admin email
// ============================================
import Head from 'next/head';
import { useState } from 'react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import { motion } from 'framer-motion';
import { openWhatsApp } from '../lib/whatsapp';

const subjects = [
  'Order Issue',
  'Return / Exchange',
  'Payment Problem',
  'Product Question',
  'Feedback / Suggestion',
  'Other',
];

export default function ContactPage() {
  const [form, setForm] = useState({ name: '', email: '', subject: subjects[0], message: '' });
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(null); // 'success' | 'error'
  const [errorMsg, setErrorMsg] = useState('');

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.message.trim()) {
      setErrorMsg('Please fill in all required fields.');
      setStatus('error');
      return;
    }
    
    setLoading(true);
    let text = `Hi ALONA LABEL,%0A%0A`;
    text += `*Name:* ${form.name.trim()}%0A`;
    text += `*Contact / Email:* ${form.email.trim()}%0A`;
    text += `*Subject:* ${form.subject}%0A%0A`;
    text += `*Message:*%0A${form.message.trim()}`;
    
    const opened = await openWhatsApp({
      encodedText: text,
      onError: (msg) => {
        setErrorMsg(msg);
        setStatus('error');
      },
    });
    setLoading(false);

    if (opened) {
      setStatus('success');
      setForm({ name: '', email: '', subject: subjects[0], message: '' });
    }
  };

  return (
    <>
      <Head>
        <title>Contact Us – ALONA</title>
        <meta name="description" content="Get in touch with ALONA support. We respond within 24 hours." />
      </Head>
      <Navbar />
      <main className="min-h-screen bg-[#050505] pt-24 pb-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          {/* Header */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-14">
            <p className="text-neon text-xs tracking-widest mb-3">WE'RE HERE FOR YOU</p>
            <h1 className="font-heading text-4xl md:text-5xl tracking-wider mb-4">Contact Us</h1>
            <p className="text-white/40 text-sm">Send us a message — we respond within 24 hours (Mon–Sat)</p>
          </motion.div>

          <div className="grid md:grid-cols-5 gap-8">
            {/* Info sidebar */}
            <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="md:col-span-2 space-y-4">
              {[
                { icon: '📧', title: 'Email', val: 'alonahelponline@gmail.com', href: 'mailto:alonahelponline@gmail.com' },
                { icon: '🕐', title: 'Response Time', val: 'Within 24 hours', href: null },
                { icon: '📅', title: 'Working Hours', val: 'Mon–Sat, 10am–6pm IST', href: null },
                { icon: '📍', title: 'Location', val: 'India', href: null },
              ].map((item) => (
                <div key={item.title} className="glass rounded-xl p-5 flex gap-4 items-start">
                  <div className="text-2xl">{item.icon}</div>
                  <div>
                    <p className="text-white/40 text-xs mb-0.5">{item.title}</p>
                    {item.href
                      ? <a href={item.href} className="text-neon text-sm hover:underline">{item.val}</a>
                      : <p className="text-white/80 text-sm">{item.val}</p>
                    }
                  </div>
                </div>
              ))}

              {/* Quick links */}
              <div className="glass rounded-xl p-5">
                <p className="text-white/40 text-xs mb-3">QUICK LINKS</p>
                <ul className="space-y-2">
                  {[
                    { label: 'Track Order', href: '/orders' },
                    { label: 'Returns Policy', href: '/returns' },
                    { label: 'FAQ', href: '/faq' },
                    { label: 'Size Guide', href: '/size-guide' },
                  ].map((l) => (
                    <li key={l.label}>
                      <a href={l.href} className="text-white/50 hover:text-neon text-sm transition-colors flex items-center gap-2">
                        <span className="text-neon text-xs">→</span>{l.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </motion.div>

            {/* Contact form */}
            <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="md:col-span-3">
              <div className="glass rounded-2xl p-6 md:p-8">
                {status === 'success' ? (
                  <div className="text-center py-10">
                    <div className="text-5xl mb-4">✉️</div>
                    <h2 className="font-heading text-2xl mb-2">Message Sent!</h2>
                    <p className="text-white/50 text-sm mb-6">We've received your message and will reply within 24 hours.</p>
                    <button
                      onClick={() => setStatus(null)}
                      className="px-6 py-2.5 glass rounded-full text-white/70 hover:text-white text-sm border border-white/10 transition-colors"
                    >
                      Send Another Message
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-5">
                    <h2 className="text-xs tracking-widest uppercase text-neon mb-2">Send a Message</h2>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-white/40 text-xs block mb-1.5">Your Name *</label>
                        <input
                          name="name"
                          value={form.name}
                          onChange={handleChange}
                          placeholder="Rahul Kumar"
                          required
                          maxLength={100}
                          className="input-alona w-full text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-white/40 text-xs block mb-1.5">Email Address *</label>
                        <input
                          name="email"
                          type="email"
                          value={form.email}
                          onChange={handleChange}
                          placeholder="rahul@email.com"
                          required
                          maxLength={200}
                          className="input-alona w-full text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-white/40 text-xs block mb-1.5">Subject</label>
                      <select
                        name="subject"
                        value={form.subject}
                        onChange={handleChange}
                        className="input-alona w-full text-sm"
                      >
                        {subjects.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-white/40 text-xs block mb-1.5">Message *</label>
                      <textarea
                        name="message"
                        value={form.message}
                        onChange={handleChange}
                        placeholder="Describe your issue or question in detail..."
                        required
                        maxLength={2000}
                        rows={5}
                        className="input-alona w-full text-sm resize-none"
                      />
                      <p className="text-white/20 text-xs mt-1 text-right">{form.message.length}/2000</p>
                    </div>

                    {status === 'error' && (
                      <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 text-red-400 text-sm">
                        {errorMsg}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3.5 gradient-neon rounded-xl text-black font-semibold hover:shadow-neon transition-all disabled:opacity-50"
                    >
                      {loading ? 'Sending...' : 'Send Message →'}
                    </button>

                    <p className="text-white/25 text-xs text-center">
                      By submitting, you agree to our <a href="/privacy" className="text-neon/60 hover:text-neon">Privacy Policy</a>
                    </p>
                  </form>
                )}
              </div>
            </motion.div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
