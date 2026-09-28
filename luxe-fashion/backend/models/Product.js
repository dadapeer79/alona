// ============================================
// PRODUCT MODEL
// ============================================
const mongoose = require('mongoose');

const imageSchema = new mongoose.Schema({
  url: { type: String, required: true },
  publicId: String, // Cloudinary public ID for deletion
  isPrimary: { type: Boolean, default: false },
});

const sizeStockSchema = new mongoose.Schema({
  size: String, // XS, S, M, L, XL, XXL or numeric 28, 30, 32...
  stock: { type: Number, default: 0 },
});

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, unique: true, lowercase: true },
  description: { type: String, required: true },
  shortDescription: String,

  // Pricing
  price: { type: Number, required: true },
  salePrice: Number, // Discounted price
  costPrice: Number, // Admin only

  // Media
  images: [imageSchema],
  model3dUrl: String, // URL to 3D model file (.glb/.gltf)
  videoUrl: String,

  // Categorization
  category: {
    type: String,
    enum: ['men', 'women', 'kids', 'accessories', 'footwear', 'bags'],
    required: true
  },
  collection: {
    type: String,
    enum: ['tops', 'bottoms', 'outerwear', 'accessories'],
    default: 'tops'
  },
  subCategory: String, // T-shirts, Jeans, Dresses...
  tags: [String],
  brand: { type: String, default: 'ALONA' },

  // Variants
  colors: [{ name: String, hex: String }],
  sizes: [sizeStockSchema],

  // Stock
  totalStock: { type: Number, default: 0 },

  // Status flags (admin controlled)
  isBestseller: { type: Boolean, default: false },
  isNewArrival: { type: Boolean, default: false },
  isTrending: { type: Boolean, default: false },
  isOnSale: { type: Boolean, default: false },
  isFeatured: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },

  // SEO
  metaTitle: String,
  metaDescription: String,

  // Ratings
  rating: { type: Number, default: 0 },
  numReviews: { type: Number, default: 0 },

  // Analytics
  viewCount: { type: Number, default: 0 },
  soldCount: { type: Number, default: 0 },

  // Material & Care
  material: String,
  careInstructions: String,
  fit: String, // Slim, Regular, Loose
  occasion: [String], // Casual, Formal, Party...

}, { timestamps: true, suppressReservedKeysWarning: true });

// Create slug from name before saving
productSchema.pre('save', function(next) {
  if (this.isModified('name') && !this.slug) {
    this.slug = this.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') + '-' + Date.now();
  }
  next();
});

// Calculate total stock from all sizes
productSchema.methods.calculateTotalStock = function() {
  return this.sizes.reduce((total, s) => total + s.stock, 0);
};

module.exports = mongoose.model('Product', productSchema);
