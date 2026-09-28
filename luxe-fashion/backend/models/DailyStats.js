// ============================================
// DAILY STATS MODEL - Aggregated Daily Analytics
// ============================================
const mongoose = require('mongoose');

const dailyStatsSchema = new mongoose.Schema({
  date: { type: Date, required: true, unique: true },
  pageViews: { type: Number, default: 0 },
  uniqueVisitors: { type: Number, default: 0 },
  newVisitors: { type: Number, default: 0 },
  totalLogins: { type: Number, default: 0 },
  totalLogouts: { type: Number, default: 0 },
  uniqueLoginUsers: { type: Number, default: 0 },
  totalOrders: { type: Number, default: 0 },
  totalRevenue: { type: Number, default: 0 },
  totalPurchases: { type: Number, default: 0 },
  cartAdditions: { type: Number, default: 0 },
  searches: { type: Number, default: 0 },
  errors: { type: Number, default: 0 },
  avgSessionDuration: { type: Number, default: 0 }, // in seconds
  bounceRate: { type: Number, default: 0 }, // percentage
  topPages: [{
    page: String,
    views: Number,
  }],
  topProducts: [{
    productId: mongoose.Schema.Types.ObjectId,
    name: String,
    views: Number,
    purchases: Number,
  }],
  trafficByHour: [{
    hour: Number, // 0-23
    views: Number,
    logins: Number,
  }],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('DailyStats', dailyStatsSchema);
