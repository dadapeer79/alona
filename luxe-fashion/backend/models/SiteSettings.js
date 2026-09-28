// ============================================
// SITE SETTINGS MODEL (Admin CMS)
// ============================================
const mongoose = require('mongoose');

const bannerSchema = new mongoose.Schema({
  title: String,
  subtitle: String,
  image: String,
  imagePublicId: String,
  link: String,
  buttonText: String,
  isActive: { type: Boolean, default: true },
  order: { type: Number, default: 0 }
});

const siteSettingsSchema = new mongoose.Schema({
  siteName: { type: String, default: 'ALONA' },
  tagline: { type: String, default: 'Wear the Future' },
  logo: String,
  favicon: String,

  // Hero Section
  hero: {
    heading: { type: String, default: 'Wear The Future' },
    subheading: { type: String, default: 'Discover premium fashion crafted for the modern soul' },
    backgroundImage: String,
    backgroundVideo: String,
    ctaText: { type: String, default: 'Shop Now' },
    ctaLink: { type: String, default: '/shop' },
    ctaText2: { type: String, default: 'Explore Collection' },
  },

  // Banners / Promotions
  banners: [bannerSchema],

  // Announcement Bar
  announcement: {
    text: { type: String, default: 'Free shipping on orders above ₹999 | Use code ALONA10 for 10% off' },
    isActive: { type: Boolean, default: true },
    bgColor: { type: String, default: '#000000' },
    textColor: { type: String, default: '#ffffff' },
  },

  // Contact
  contactEmail: String,
  contactPhone: String,
  address: String,

  // Social Links
  social: {
    instagram: String,
    facebook: String,
    twitter: String,
    youtube: String,
    pinterest: String,
  },

  // SEO
  metaTitle: String,
  metaDescription: String,
  metaKeywords: String,

  // Shipping
  freeShippingAbove: { type: Number, default: 999 },
  standardShippingCharge: { type: Number, default: 49 },

}, { timestamps: true });

module.exports = mongoose.model('SiteSettings', siteSettingsSchema);
