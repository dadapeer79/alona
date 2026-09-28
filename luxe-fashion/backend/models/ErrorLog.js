// ============================================
// ERROR LOG MODEL - Track Crashes & Errors
// ============================================
const mongoose = require('mongoose');

const errorLogSchema = new mongoose.Schema({
  errorType: {
    type: String,
    enum: ['validation_error', 'database_error', 'auth_error', 'server_error', 'network_error', 'payment_error'],
    default: 'server_error',
  },
  message: { type: String, required: true },
  stack: String,
  code: String,
  statusCode: { type: Number, default: 500 },
  endpoint: String,
  method: String,
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  ipAddress: String,
  userAgent: String,
  metadata: mongoose.Schema.Types.Mixed,
  isResolved: { type: Boolean, default: false },
  resolvedAt: Date,
  resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  timestamp: { type: Date, default: Date.now, index: true },
  createdAt: { type: Date, default: Date.now, index: true, expires: 2592000 }, // Auto-delete after 30 days
});

// Index for faster queries
errorLogSchema.index({ timestamp: -1 });
errorLogSchema.index({ errorType: 1, timestamp: -1 });
errorLogSchema.index({ isResolved: 1, timestamp: -1 });

module.exports = mongoose.model('ErrorLog', errorLogSchema);
