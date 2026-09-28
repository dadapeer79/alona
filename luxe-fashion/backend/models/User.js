// ============================================
// USER MODEL
// ============================================
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const addressSchema = new mongoose.Schema({
  label: { type: String, default: 'Home' }, // Home, Work, Other
  fullName: String,
  phone: String,
  line1: String,
  line2: String,
  city: String,
  state: String,
  pincode: String,
  country: { type: String, default: 'India' },
  isDefault: { type: Boolean, default: false },
});

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, unique: true, sparse: true, lowercase: true },
  phone: { type: String, unique: true, sparse: true },
  password: { type: String, select: false }, // For manual signup if added later
  avatar: { type: String, default: '' },
  googleId: { type: String, unique: true, sparse: true },
  emailVerified: { type: Boolean, default: false },
  phoneVerified: { type: Boolean, default: false },
  googleVerified: { type: Boolean, default: false },

  // Login method tracking
  loginMethod: {
    type: String,
    enum: ['google', 'phone', 'email'],
    default: 'email'
  },

  // Profile
  gender: { type: String, enum: ['Male', 'Female', 'Other', ''] },
  dateOfBirth: Date,

  // Relationships
  wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
  addresses: [addressSchema],

  // Roles
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  isActive: { type: Boolean, default: true },

  // Phone OTP fields
  otp: String,
  otpExpiry: Date,
  resetPasswordOtp: String,
  resetPasswordOtpExpiry: Date,
  resetPasswordOtpAttempts: { type: Number, default: 0 },

  // Timestamps
  lastLogin: { type: Date, default: Date.now },
}, { timestamps: true });

// Hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password') || !this.password) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Compare password method
userSchema.methods.comparePassword = async function(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
