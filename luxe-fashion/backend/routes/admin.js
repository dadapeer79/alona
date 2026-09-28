// ============================================
// ADMIN ROUTES - Full CMS Control
// ============================================
const express = require('express');
const router = express.Router();
const Product = require('../models/Product');
const Order = require('../models/Order');
const User = require('../models/User');
const SiteSettings = require('../models/SiteSettings');
const NewsletterSubscriber = require('../models/NewsletterSubscriber');
const { protect, adminOnly } = require('../middleware/auth');

// Debug endpoint - check what token is being sent (PUBLIC)
router.get('/debug/token-check', (req, res) => {
  const authHeader = req.headers.authorization;
  const cookieToken = req.cookies?.token;
  const visitorId = req.headers['x-visitor-id'];
  
  res.json({
    success: true,
    hasAuthHeader: !!authHeader,
    authHeaderPrefix: authHeader?.split(' ')[0],
    tokenLength: authHeader?.split(' ')[1]?.length || 0,
    hasCookieToken: !!cookieToken,
    hasVisitorId: !!visitorId,
    allHeaders: Object.keys(req.headers)
  });
});

// All admin routes require auth + admin role
router.use(protect, adminOnly);

// ─── Dashboard Stats ──────────────────────────
router.get('/dashboard', async (req, res) => {
  try {
    const [
      totalOrders, pendingOrders, totalRevenue,
      totalProducts, totalUsers, totalNewsletterSubscribers, recentOrders, recentSubscribers
    ] = await Promise.all([
      Order.countDocuments(),
      Order.countDocuments({ orderStatus: 'pending' }),
      Order.aggregate([
        { $match: { paymentStatus: 'paid' } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } }
      ]),
      Product.countDocuments({ isActive: true }),
      User.countDocuments({ role: 'user' }),
      NewsletterSubscriber.countDocuments({ isActive: true }),
      Order.find().sort({ createdAt: -1 }).limit(10).lean()
      ,
      NewsletterSubscriber.find({ isActive: true }).sort({ createdAt: -1 }).limit(8).lean()
    ]);

    // Revenue by month (last 6 months)
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const monthlyRevenue = await Order.aggregate([
      { $match: { paymentStatus: 'paid', createdAt: { $gte: sixMonthsAgo } } },
      { $group: {
        _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
        revenue: { $sum: '$totalAmount' },
        orders: { $sum: 1 }
      }},
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);

    res.json({
      success: true,
      stats: {
        totalOrders,
        pendingOrders,
        totalRevenue: totalRevenue[0]?.total || 0,
        totalProducts,
        totalUsers,
        totalNewsletterSubscribers,
        recentOrders,
        recentSubscribers,
        monthlyRevenue
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Site Settings: Get ───────────────────────
router.get('/settings', async (req, res) => {
  try {
    let settings = await SiteSettings.findOne();
    if (!settings) settings = await SiteSettings.create({});
    res.json({ success: true, settings });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Site Settings: Update ────────────────────
router.put('/settings', async (req, res) => {
  try {
    let settings = await SiteSettings.findOne();
    if (!settings) {
      settings = new SiteSettings(req.body);
    } else {
      Object.assign(settings, req.body);
    }
    await settings.save();
    res.json({ success: true, settings });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Get All Users (Admin) ────────────────────
router.get('/users', async (req, res) => {
  try {
    const { page = 1, limit = 20, search } = req.query;
    const filter = { role: 'user' };
    if (search) filter.$or = [
      { name: new RegExp(search, 'i') },
      { email: new RegExp(search, 'i') },
      { phone: new RegExp(search, 'i') }
    ];
    const skip = (Number(page) - 1) * Number(limit);
    const [users, total] = await Promise.all([
      User.find(filter).select('-password -otp').sort({ createdAt: -1 }).skip(skip).limit(Number(limit)).lean(),
      User.countDocuments(filter)
    ]);
    res.json({ success: true, users, total });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Get Verified Users (Admin) ──────────────
router.get('/verified-users', async (req, res) => {
  try {
    const { search } = req.query;
    const filter = {
      role: 'user',
      $or: [
        { emailVerified: true },
        { phoneVerified: true },
        { googleVerified: true }
      ]
    };

    if (search) {
      filter.$and = [{
        $or: [
          { name: new RegExp(search, 'i') },
          { email: new RegExp(search, 'i') },
          { phone: new RegExp(search, 'i') }
        ]
      }];
    }

    const users = await User.find(filter)
      .select('-password -otp')
      .sort({ lastLogin: -1, createdAt: -1 })
      .lean();

    res.json({ success: true, users });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Toggle User Active Status ────────────────
router.patch('/users/:id/toggle', async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    user.isActive = !user.isActive;
    await user.save();
    res.json({ success: true, isActive: user.isActive });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Get Newsletter Subscribers ────────────────
router.get('/newsletter', async (req, res) => {
  try {
    const subscribers = await NewsletterSubscriber.find({ isActive: true })
      .sort({ subscribedAt: -1 })
      .lean();
    res.json({ success: true, subscribers, count: subscribers.length });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
