// ============================================
// ANALYTICS MODEL - Track Page Views & Events
// ============================================
const mongoose = require('mongoose');

const analyticsSchema = new mongoose.Schema({
  eventType: {
    type: String,
    enum: ['page_view', 'api_request', 'click', 'search', 'add_to_cart', 'remove_from_cart', 'purchase', 'login', 'logout'],
    required: true,
  },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  visitorId: { type: String, index: true },
  sessionId: String,
  page: String, // Which page/route
  endpoint: String,
  method: String, // GET, POST, etc
  statusCode: Number,
  ipAddress: String,
  userAgent: String,
  referrer: String,
  duration: Number, // Time spent on page
  metadata: mongoose.Schema.Types.Mixed, // Any additional data
  timestamp: { type: Date, default: Date.now, index: true },
  createdAt: { type: Date, default: Date.now, index: true, expires: 7776000 }, // Auto-delete after 90 days
});

// Index for faster queries
analyticsSchema.index({ timestamp: -1 });
analyticsSchema.index({ eventType: 1, timestamp: -1 });
analyticsSchema.index({ userId: 1, timestamp: -1 });
analyticsSchema.index({ visitorId: 1, timestamp: -1 });
analyticsSchema.index({ page: 1, timestamp: -1 });

module.exports = mongoose.model('Analytics', analyticsSchema);
