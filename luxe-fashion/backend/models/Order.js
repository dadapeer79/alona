// ============================================
// ORDER MODEL
// ============================================
const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

const orderItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  name: String,
  image: String,
  price: Number,
  quantity: { type: Number, required: true, min: 1 },
  size: String,
  color: String,
});

const shippingAddressSchema = new mongoose.Schema({
  fullName: { type: String, required: true },
  phone: { type: String, required: true },
  email: String,
  line1: { type: String, required: true },
  line2: String,
  city: { type: String, required: true },
  state: { type: String, required: true },
  pincode: { type: String, required: true },
  country: { type: String, default: 'India' },
  lat: Number,   // from geolocation
  lng: Number,
});

const orderSchema = new mongoose.Schema({
  // Unique order ID (user-friendly)
  orderId: {
    type: String,
    unique: true,
    default: () => 'LXF' + Date.now().toString(36).toUpperCase() + uuidv4().slice(0,4).toUpperCase()
  },

  // User reference
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  userName: String,
  userEmail: String,
  userPhone: String,

  // Order Items
  items: [orderItemSchema],

  // Shipping
  shippingAddress: shippingAddressSchema,
  shippingCharge: { type: Number, default: 0 },

  // Pricing
  subtotal: { type: Number, required: true },
  discount: { type: Number, default: 0 },
  couponCode: String,
  totalAmount: { type: Number, required: true },

  // Payment
  paymentMethod: {
    type: String,
    enum: ['upi', 'cod'],
    default: 'upi'
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'partial', 'paid', 'failed', 'refunded'],
    default: 'pending'
  },
  upiTransactionId: String,
  advancePaidAmount: { type: Number, default: 0 },
  codDueAmount: { type: Number, default: 0 },
  paidAt: Date,

  // Order Status
  orderStatus: {
    type: String,
    enum: ['pending', 'processing', 'shipped', 'delivered', 'cancelled'],
    default: 'pending'
  },

  // Tracking
  trackingNumber: String,
  carrier: String,

  // Status History (for tracking timeline)
  statusHistory: [{
    status: String,
    note: String,
    updatedAt: { type: Date, default: Date.now },
    updatedBy: String
  }],

  // Notes
  customerNote: String,
  adminNote: String,

  deliveredAt: Date,
  cancelledAt: Date,
}, { timestamps: true });

module.exports = mongoose.model('Order', orderSchema);
