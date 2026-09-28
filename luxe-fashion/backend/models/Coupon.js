// ============================================
// COUPON MODEL
// ============================================
const mongoose = require('mongoose');

const couponSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true },
  description: String,

  discountType: {
    type: String,
    enum: ['percentage', 'fixed'],
    required: true
  },
  discountValue: { type: Number, required: true }, // 20 = 20% or ₹20

  minOrderAmount: { type: Number, default: 0 },
  maxDiscount: Number, // Cap for percentage discounts

  usageLimit: Number, // Total times this coupon can be used
  usedCount: { type: Number, default: 0 },
  perUserLimit: { type: Number, default: 1 },

  applicableCategories: [String],
  excludedProducts: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],

  validFrom: { type: Date, required: true },
  validUntil: { type: Date, required: true },
  isActive: { type: Boolean, default: true },

  usedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
}, { timestamps: true });

// Check if coupon is valid
couponSchema.methods.isValid = function(orderAmount, userId) {
  const now = new Date();
  if (!this.isActive) return { valid: false, message: 'Coupon is inactive' };
  if (now < this.validFrom) return { valid: false, message: 'Coupon not yet active' };
  if (now > this.validUntil) return { valid: false, message: 'Coupon has expired' };
  if (this.usageLimit && this.usedCount >= this.usageLimit) return { valid: false, message: 'Coupon usage limit reached' };
  if (orderAmount < this.minOrderAmount) return { valid: false, message: `Minimum order ₹${this.minOrderAmount} required` };
  return { valid: true };
};

module.exports = mongoose.model('Coupon', couponSchema);
