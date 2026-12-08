// ============================================
// ANNOUNCEMENT BAR - Scrolling promo text
// ============================================
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { getApiBaseUrl } from '../../lib/apiBaseUrl';

const defaultText = 'Free shipping on orders above ₹999  •  New drops every Friday  •  Use ALONA10 for 10% off';

export default function AnnouncementBar() {
  const [text, setText] = useState(defaultText);
  const [isVisible, setIsVisible] = useState(true);

  // Fetch from Supabase
  useEffect(() => {
    import('../../lib/supabase').then(({ supabase }) => {
      supabase.from('site_content').select('text_content').eq('section_key', 'announcement_bar').single()
        .then(({ data }) => {
          if (data && data.text_content) {
            setText(data.text_content);
          }
        })
        .catch(() => {});
    });
  }, []);

  if (!isVisible) return null;

  return (
    <div className="announcement-bar text-center py-2 px-9 text-[11px] sm:text-xs tracking-widest text-black relative overflow-hidden">
      <div className="absolute inset-0 announcement-bar" />
      <div className="relative flex items-center justify-center gap-8 overflow-hidden">
        {/* Scrolling ticker */}
        <motion.div
          animate={{ x: ['0%', '-50%'] }}
          transition={{ duration: 25, repeat: Infinity, ease: 'linear' }}
          className="flex gap-16 whitespace-nowrap font-semibold"
        >
          {[...Array(3)].map((_, i) => (
            <span key={i}>{text}</span>
          ))}
        </motion.div>
      </div>
      <button
        type="button"
        aria-label="Dismiss announcement"
        onClick={() => setIsVisible(false)}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded text-black/60 hover:text-black"
      >
        ✕
      </button>
    </div>
  );
}
