// ============================================
// SIZE GUIDE PAGE
// ============================================
import Head from 'next/head';
import { useState } from 'react';
import Navbar from '../components/layout/Navbar';
import Footer from '../components/layout/Footer';
import { motion } from 'framer-motion';

const categories = ['T-Shirts & Tops', 'Shirts', 'Bottoms / Jeans', 'Outerwear / Jackets'];

const sizeData = {
  'T-Shirts & Tops': {
    headers: ['Size', 'Chest (in)', 'Waist (in)', 'Length (in)', 'Shoulder (in)'],
    rows: [
      ['XS', '35–36', '29–30', '27', '16'],
      ['S',  '37–38', '31–32', '28', '17'],
      ['M',  '39–40', '33–34', '29', '18'],
      ['L',  '41–43', '35–37', '30', '19'],
      ['XL', '44–46', '38–40', '31', '20'],
      ['XXL','47–49', '41–44', '32', '21'],
      ['3XL','50–52', '45–48', '33', '22'],
    ]
  },
  'Shirts': {
    headers: ['Size', 'Chest (in)', 'Waist (in)', 'Length (in)', 'Sleeve (in)'],
    rows: [
      ['XS', '35–36', '29–30', '28', '32'],
      ['S',  '37–38', '31–32', '29', '33'],
      ['M',  '39–40', '33–34', '30', '34'],
      ['L',  '41–43', '35–37', '31', '35'],
      ['XL', '44–46', '38–40', '32', '36'],
      ['XXL','47–49', '41–44', '33', '37'],
    ]
  },
  'Bottoms / Jeans': {
    headers: ['Size', 'Waist (in)', 'Hip (in)', 'Inseam (in)', 'Rise (in)'],
    rows: [
      ['28', '28', '36', '30', '10'],
      ['30', '30', '38', '30', '10.5'],
      ['32', '32', '40', '31', '11'],
      ['34', '34', '42', '31', '11.5'],
      ['36', '36', '44', '32', '12'],
      ['38', '38', '46', '32', '12.5'],
      ['40', '40', '48', '33', '13'],
    ]
  },
  'Outerwear / Jackets': {
    headers: ['Size', 'Chest (in)', 'Waist (in)', 'Length (in)', 'Sleeve (in)'],
    rows: [
      ['S',  '38–39', '32–33', '27', '34.5'],
      ['M',  '40–41', '34–35', '28', '35.5'],
      ['L',  '42–44', '36–38', '29', '36.5'],
      ['XL', '45–47', '39–41', '30', '37.5'],
      ['XXL','48–50', '42–44', '31', '38.5'],
    ]
  },
};

const howToMeasure = [
  { part: 'Chest', icon: '📏', desc: 'Measure around the fullest part of your chest, keeping the tape parallel to the ground.' },
  { part: 'Waist', icon: '📐', desc: 'Measure around your natural waistline, just above the belly button.' },
  { part: 'Shoulder', icon: '↔', desc: 'Measure from the tip of one shoulder to the tip of the other, across the back.' },
  { part: 'Length', icon: '↕', desc: 'Measure from the top of your shoulder straight down to where you want the garment to end.' },
  { part: 'Inseam', icon: '📏', desc: 'Measure from the crotch seam to the bottom of the leg along the inner leg.' },
];

export default function SizeGuidePage() {
  const [active, setActive] = useState(categories[0]);

  return (
    <>
      <Head>
        <title>Size Guide – ALONA</title>
        <meta name="description" content="Find your perfect fit with the ALONA size guide." />
      </Head>
      <Navbar />
      <main className="min-h-screen bg-[#050505] pt-24 pb-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          {/* Header */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-14">
            <p className="text-neon text-xs tracking-widest mb-3">FIND YOUR FIT</p>
            <h1 className="font-heading text-4xl md:text-5xl tracking-wider mb-4">Size Guide</h1>
            <p className="text-white/40 text-sm">All measurements are in inches. When in doubt, size up.</p>
          </motion.div>

          {/* Tip banner */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-neon/10 border border-neon/20 rounded-xl p-4 mb-8 flex gap-3 items-start">
            <span className="text-neon text-lg">💡</span>
            <p className="text-white/70 text-sm"><span className="text-neon font-medium">Pro tip:</span> ALONA streetwear is cut slim. If you're between sizes, go one size up for a more relaxed, comfortable fit.</p>
          </motion.div>

          {/* Category tabs */}
          <div className="flex gap-2 flex-wrap mb-6">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setActive(cat)}
                className={`px-4 py-2 rounded-full text-xs font-medium transition-all ${active === cat ? 'gradient-neon text-black' : 'glass text-white/50 hover:text-white'}`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Size table */}
          <motion.div
            key={active}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass rounded-2xl overflow-hidden mb-10"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-white/5">
                    {sizeData[active].headers.map((h) => (
                      <th key={h} className={`px-5 py-4 text-left font-medium text-xs tracking-wider uppercase ${h === 'Size' ? 'text-neon' : 'text-white/50'}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sizeData[active].rows.map((row, i) => (
                    <tr key={row[0]} className={`border-t border-white/5 hover:bg-white/5 transition-colors ${i % 2 === 0 ? '' : 'bg-white/[0.02]'}`}>
                      {row.map((cell, j) => (
                        <td key={j} className={`px-5 py-3.5 ${j === 0 ? 'text-neon font-semibold' : 'text-white/60'}`}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>

          {/* How to measure */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="glass rounded-2xl p-6 md:p-8">
            <h2 className="text-xs tracking-widest uppercase text-neon mb-6">How to Measure</h2>
            <div className="grid md:grid-cols-2 gap-5">
              {howToMeasure.map((item) => (
                <div key={item.part} className="flex gap-4">
                  <div className="w-10 h-10 glass rounded-full flex items-center justify-center text-lg flex-shrink-0">{item.icon}</div>
                  <div>
                    <p className="text-white font-medium mb-1">{item.part}</p>
                    <p className="text-white/50 text-sm leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          <p className="text-center text-white/30 text-xs mt-8">
            Still not sure about your size? <a href="/contact" className="text-neon hover:underline">Ask us</a> — we'll help you pick the right fit.
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
