// ============================================
// ANALYTICS ROUTES
// ============================================
const express = require('express');
const router = express.Router();
const Analytics = require('../models/Analytics');
const ErrorLog = require('../models/ErrorLog');
const { protect, adminOnly } = require('../middleware/auth');

const VALID_EVENT_TYPES = new Set([
  'page_view',
  'click',
  'search',
  'add_to_cart',
  'remove_from_cart',
  'purchase',
  'login',
  'logout',
]);

const getClientIP = (req) => (
  req.headers['x-forwarded-for']?.split(',')[0].trim() ||
  req.socket.remoteAddress ||
  'unknown'
);

const getCountryFromHeaders = (headers = {}) => (
  headers['cf-ipcountry'] ||
  headers['x-vercel-ip-country'] ||
  headers['x-country-code'] ||
  headers['x-country'] ||
  'Unknown'
);

const getBrowserFromUA = (ua = '') => {
  const userAgent = ua.toLowerCase();
  if (userAgent.includes('edg/')) return 'Edge';
  if (userAgent.includes('chrome/') && !userAgent.includes('edg/')) return 'Chrome';
  if (userAgent.includes('safari/') && !userAgent.includes('chrome/')) return 'Safari';
  if (userAgent.includes('firefox/')) return 'Firefox';
  if (userAgent.includes('opr/') || userAgent.includes('opera/')) return 'Opera';
  return 'Other';
};

const getDeviceTypeFromUA = (ua = '') => {
  const userAgent = ua.toLowerCase();
  if (/ipad|tablet|kindle|playbook/.test(userAgent)) return 'Tablet';
  if (/mobi|android|iphone|ipod/.test(userAgent)) return 'Mobile';
  return 'Desktop';
};

const uniqueVisitorCount = async (startDate) => {
  const rows = await Analytics.aggregate([
    {
      $match: {
        eventType: 'page_view',
        timestamp: { $gte: startDate },
      },
    },
    {
      $project: {
        uniqueKey: {
          $ifNull: [
            '$visitorId',
            {
              $cond: [
                { $ne: ['$userId', null] },
                { $concat: ['user:', { $toString: '$userId' }] },
                null,
              ],
            },
          ],
        },
      },
    },
    {
      $match: { uniqueKey: { $ne: null } },
    },
    {
      $group: { _id: '$uniqueKey' },
    },
  ]);

  return rows.length;
};

// Public tracker: records real visits and actions from frontend (including before login)
router.post('/track', async (req, res) => {
  try {
    const {
      eventType = 'page_view',
      visitorId,
      sessionId,
      page,
      endpoint,
      method,
      referrer,
      duration,
      metadata,
    } = req.body || {};

    if (!VALID_EVENT_TYPES.has(eventType)) {
      return res.status(400).json({ success: false, message: 'Invalid eventType' });
    }

    if (!visitorId || typeof visitorId !== 'string') {
      return res.status(400).json({ success: false, message: 'visitorId is required' });
    }

    await Analytics.create({
      eventType,
      userId: null,
      visitorId,
      sessionId,
      page,
      endpoint,
      method,
      referrer,
      duration,
      metadata: {
        ...(metadata || {}),
        country: (metadata && metadata.country) || getCountryFromHeaders(req.headers),
      },
      ipAddress: getClientIP(req),
      userAgent: req.headers['user-agent'],
    });

    return res.json({ success: true });
  } catch (error) {
    console.error('Track event error:', error);
    return res.status(500).json({ success: false, message: 'Failed to track event' });
  }
});

// ─── Protected by admin authentication ───────
router.use(protect);
router.use(adminOnly);

// GET: Dashboard Summary
router.get('/dashboard/summary', async (req, res) => {
  try {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const lastWeek = new Date(today);
    lastWeek.setDate(lastWeek.getDate() - 7);
    const lastMonth = new Date(today);
    lastMonth.setMonth(lastMonth.getMonth() - 1);

    const todayPageViews = await Analytics.countDocuments({
      eventType: 'page_view',
      timestamp: { $gte: today },
    });

    const todayLogins = await Analytics.countDocuments({
      eventType: 'login',
      timestamp: { $gte: today },
    });

    const todayUniqueUsers = await uniqueVisitorCount(today);

    const todayErrors = await ErrorLog.countDocuments({
      timestamp: { $gte: today },
    });

    const weekPageViews = await Analytics.countDocuments({
      eventType: 'page_view',
      timestamp: { $gte: lastWeek },
    });

    const weekUniqueUsers = await uniqueVisitorCount(lastWeek);

    const monthPageViews = await Analytics.countDocuments({
      eventType: 'page_view',
      timestamp: { $gte: lastMonth },
    });

    const activeErrors = await ErrorLog.countDocuments({ isResolved: false });

    const topErrorsToday = await ErrorLog.aggregate([
      { $match: { timestamp: { $gte: today } } },
      { $group: { _id: '$errorType', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 5 },
    ]);

    res.json({
      today: {
        pageViews: todayPageViews,
        logins: todayLogins,
        uniqueUsers: todayUniqueUsers,
        errors: todayErrors,
      },
      week: {
        pageViews: weekPageViews,
        uniqueUsers: weekUniqueUsers,
      },
      month: {
        pageViews: monthPageViews,
      },
      activeErrors,
      topErrors: topErrorsToday,
    });
  } catch (error) {
    console.error('Dashboard summary error:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard summary' });
  }
});

// GET: Traffic by Hour (Today)
router.get('/dashboard/traffic-by-hour', async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const trafficByHour = await Analytics.aggregate([
      {
        $match: {
          eventType: 'page_view',
          timestamp: { $gte: today },
        },
      },
      {
        $group: {
          _id: { $hour: '$timestamp' },
          views: { $sum: 1 },
          visitors: { $addToSet: '$visitorId' },
        },
      },
      {
        $project: {
          hour: '$_id',
          views: 1,
          uniqueUsers: {
            $size: {
              $filter: {
                input: '$visitors',
                as: 'visitor',
                cond: { $ne: ['$$visitor', null] },
              },
            },
          },
          _id: 0,
        },
      },
      { $sort: { hour: 1 } },
    ]);

    const fullData = Array.from({ length: 24 }, (_, i) => {
      const existing = trafficByHour.find((item) => item.hour === i);
      return existing || { hour: i, views: 0, uniqueUsers: 0 };
    });

    res.json(fullData);
  } catch (error) {
    console.error('Traffic by hour error:', error);
    res.status(500).json({ error: 'Failed to fetch traffic data' });
  }
});

// GET: Traffic by Day (Last 30 days)
router.get('/dashboard/traffic-by-day', async (req, res) => {
  try {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    thirtyDaysAgo.setHours(0, 0, 0, 0);

    const trafficByDay = await Analytics.aggregate([
      {
        $match: {
          eventType: 'page_view',
          timestamp: { $gte: thirtyDaysAgo },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } },
          views: { $sum: 1 },
          visitors: { $addToSet: '$visitorId' },
        },
      },
      {
        $project: {
          date: '$_id',
          views: 1,
          uniqueUsers: {
            $size: {
              $filter: {
                input: '$visitors',
                as: 'visitor',
                cond: { $ne: ['$$visitor', null] },
              },
            },
          },
          _id: 0,
        },
      },
      { $sort: { date: 1 } },
    ]);

    res.json(trafficByDay);
  } catch (error) {
    console.error('Traffic by day error:', error);
    res.status(500).json({ error: 'Failed to fetch traffic data' });
  }
});

// GET: Top Pages
router.get('/dashboard/top-pages', async (req, res) => {
  try {
    const { days = 7 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days, 10));

    const topPages = await Analytics.aggregate([
      {
        $match: {
          eventType: 'page_view',
          timestamp: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: '$page',
          views: { $sum: 1 },
          visitors: { $addToSet: '$visitorId' },
        },
      },
      {
        $project: {
          page: '$_id',
          views: 1,
          uniqueUsers: {
            $size: {
              $filter: {
                input: '$visitors',
                as: 'visitor',
                cond: { $ne: ['$$visitor', null] },
              },
            },
          },
          _id: 0,
        },
      },
      { $sort: { views: -1 } },
      { $limit: 10 },
    ]);

    res.json(topPages);
  } catch (error) {
    console.error('Top pages error:', error);
    res.status(500).json({ error: 'Failed to fetch top pages' });
  }
});

// GET: Login Analytics
router.get('/dashboard/login-analytics', async (req, res) => {
  try {
    const { days = 7 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days, 10));

    const loginAnalytics = await Analytics.aggregate([
      {
        $match: {
          eventType: 'login',
          timestamp: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } },
          totalLogins: { $sum: 1 },
          uniqueUsers: { $addToSet: '$userId' },
        },
      },
      {
        $project: {
          date: '$_id',
          totalLogins: 1,
          uniqueUsers: {
            $size: {
              $filter: {
                input: '$uniqueUsers',
                as: 'user',
                cond: { $ne: ['$$user', null] },
              },
            },
          },
          _id: 0,
        },
      },
      { $sort: { date: 1 } },
    ]);

    const peakLoginTime = await Analytics.aggregate([
      {
        $match: {
          eventType: 'login',
          timestamp: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: { $hour: '$timestamp' },
          logins: { $sum: 1 },
        },
      },
      { $sort: { logins: -1 } },
      { $limit: 1 },
    ]);

    res.json({
      loginsByDay: loginAnalytics,
      peakLoginHour: peakLoginTime[0]?._id || 0,
      peakLoginCount: peakLoginTime[0]?.logins || 0,
    });
  } catch (error) {
    console.error('Login analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch login analytics' });
  }
});

// GET: Error Logs
router.get('/dashboard/errors', async (req, res) => {
  try {
    const { limit = 20, resolved = false } = req.query;
    const skip = parseInt(req.query.skip || 0, 10);

    const errors = await ErrorLog.find({ isResolved: resolved === 'true' })
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(parseInt(limit, 10));

    const total = await ErrorLog.countDocuments({ isResolved: resolved === 'true' });

    const errorStats = await ErrorLog.aggregate([
      {
        $group: {
          _id: '$errorType',
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } },
    ]);

    res.json({
      errors,
      total,
      stats: errorStats,
    });
  } catch (error) {
    console.error('Error logs error:', error);
    res.status(500).json({ error: 'Failed to fetch error logs' });
  }
});

// POST: Mark Error as Resolved
router.post('/dashboard/errors/:id/resolve', async (req, res) => {
  try {
    const error = await ErrorLog.findByIdAndUpdate(
      req.params.id,
      {
        isResolved: true,
        resolvedAt: new Date(),
        resolvedBy: req.user._id,
      },
      { new: true }
    );

    res.json(error);
  } catch (error) {
    console.error('Error resolving error log:', error);
    res.status(500).json({ error: 'Failed to resolve error' });
  }
});

// GET: Website Health Status
router.get('/dashboard/health', async (req, res) => {
  try {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const recentErrors = await ErrorLog.countDocuments({
      timestamp: { $gte: oneHourAgo },
    });

    const todayErrors = await ErrorLog.countDocuments({
      timestamp: { $gte: today },
    });

    const recentRequests = await Analytics.countDocuments({
      eventType: 'api_request',
      timestamp: { $gte: oneHourAgo },
    });

    const errorRate = recentRequests > 0 ? (recentErrors / recentRequests) * 100 : 0;
    const uptime = Math.max(0, 100 - errorRate);

    res.json({
      status: uptime > 95 ? 'healthy' : uptime > 85 ? 'degraded' : 'unhealthy',
      uptime: uptime.toFixed(2),
      recentErrors,
      todayErrors,
      recentRequests,
    });
  } catch (error) {
    console.error('Health check error:', error);
    res.status(500).json({ error: 'Failed to fetch health status' });
  }
});

// GET: Overall Statistics
router.get('/dashboard/statistics', async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days, 10));

    const totalPageViews = await Analytics.countDocuments({
      eventType: 'page_view',
      timestamp: { $gte: startDate },
    });

    const totalLogins = await Analytics.countDocuments({
      eventType: 'login',
      timestamp: { $gte: startDate },
    });

    const uniqueVisitors = await uniqueVisitorCount(startDate);

    const totalPurchases = await Analytics.countDocuments({
      eventType: 'purchase',
      timestamp: { $gte: startDate },
    });

    const totalErrors = await ErrorLog.countDocuments({
      timestamp: { $gte: startDate },
    });

    const avgSessionDuration = await Analytics.aggregate([
      {
        $match: {
          timestamp: { $gte: startDate },
          duration: { $exists: true },
        },
      },
      {
        $group: {
          _id: null,
          avgDuration: { $avg: '$duration' },
        },
      },
    ]);

    res.json({
      period: `${days} days`,
      totalPageViews,
      totalLogins,
      uniqueVisitors,
      totalPurchases,
      totalErrors,
      avgSessionDuration: avgSessionDuration[0]?.avgDuration || 0,
    });
  } catch (error) {
    console.error('Statistics error:', error);
    res.status(500).json({ error: 'Failed to fetch statistics' });
  }
});

// GET: Live Active Users (last 5 minutes)
router.get('/dashboard/live-users', async (req, res) => {
  try {
    const windowMinutes = parseInt(req.query.minutes || 5, 10);
    const since = new Date(Date.now() - windowMinutes * 60 * 1000);

    const active = await Analytics.aggregate([
      {
        $match: {
          timestamp: { $gte: since },
          eventType: { $in: ['page_view', 'api_request'] },
        },
      },
      {
        $project: {
          uniqueKey: {
            $ifNull: [
              '$visitorId',
              {
                $cond: [
                  { $ne: ['$userId', null] },
                  { $concat: ['user:', { $toString: '$userId' }] },
                  null,
                ],
              },
            ],
          },
          page: 1,
          timestamp: 1,
        },
      },
      { $match: { uniqueKey: { $ne: null } } },
      {
        $group: {
          _id: '$uniqueKey',
          lastSeen: { $max: '$timestamp' },
          pages: { $addToSet: '$page' },
        },
      },
    ]);

    res.json({
      windowMinutes,
      liveUsers: active.length,
      sample: active.slice(0, 10),
    });
  } catch (error) {
    console.error('Live users error:', error);
    res.status(500).json({ error: 'Failed to fetch live users' });
  }
});

// GET: Audience Breakdown (country, device, browser)
router.get('/dashboard/audience-breakdown', async (req, res) => {
  try {
    const days = parseInt(req.query.days || 7, 10);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const pageViewEvents = await Analytics.find(
      {
        eventType: 'page_view',
        timestamp: { $gte: startDate },
      },
      {
        visitorId: 1,
        userId: 1,
        userAgent: 1,
        metadata: 1,
      }
    ).lean();

    const countryMap = new Map();
    const deviceMap = new Map();
    const browserMap = new Map();

    pageViewEvents.forEach((event) => {
      const country = event?.metadata?.country || 'Unknown';
      const device = getDeviceTypeFromUA(event.userAgent || '');
      const browser = getBrowserFromUA(event.userAgent || '');

      countryMap.set(country, (countryMap.get(country) || 0) + 1);
      deviceMap.set(device, (deviceMap.get(device) || 0) + 1);
      browserMap.set(browser, (browserMap.get(browser) || 0) + 1);
    });

    const toList = (map) => Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);

    res.json({
      days,
      countries: toList(countryMap).slice(0, 10),
      devices: toList(deviceMap),
      browsers: toList(browserMap),
    });
  } catch (error) {
    console.error('Audience breakdown error:', error);
    res.status(500).json({ error: 'Failed to fetch audience breakdown' });
  }
});

// GET: Conversion Funnel (visit -> product view -> add to cart -> purchase)
router.get('/dashboard/conversion-funnel', async (req, res) => {
  try {
    const days = parseInt(req.query.days || 7, 10);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const events = await Analytics.find(
      {
        eventType: { $in: ['page_view', 'add_to_cart', 'purchase'] },
        timestamp: { $gte: startDate },
      },
      {
        eventType: 1,
        page: 1,
        visitorId: 1,
        userId: 1,
      }
    ).lean();

    const byStage = {
      visits: new Set(),
      productViews: new Set(),
      addToCart: new Set(),
      purchases: new Set(),
    };

    const getKey = (event) => event.visitorId || (event.userId ? `user:${String(event.userId)}` : null);

    events.forEach((event) => {
      const key = getKey(event);
      if (!key) return;

      if (event.eventType === 'page_view') {
        byStage.visits.add(key);
        if ((event.page || '').startsWith('/product')) {
          byStage.productViews.add(key);
        }
      }

      if (event.eventType === 'add_to_cart') {
        byStage.addToCart.add(key);
      }

      if (event.eventType === 'purchase') {
        byStage.purchases.add(key);
      }
    });

    const visits = byStage.visits.size;
    const productViews = byStage.productViews.size;
    const addToCart = byStage.addToCart.size;
    const purchases = byStage.purchases.size;

    const percent = (count) => (visits > 0 ? Number(((count / visits) * 100).toFixed(2)) : 0);

    res.json({
      days,
      stages: [
        { name: 'Visits', users: visits, conversionFromVisits: 100 },
        { name: 'Product Views', users: productViews, conversionFromVisits: percent(productViews) },
        { name: 'Add To Cart', users: addToCart, conversionFromVisits: percent(addToCart) },
        { name: 'Purchases', users: purchases, conversionFromVisits: percent(purchases) },
      ],
    });
  } catch (error) {
    console.error('Conversion funnel error:', error);
    res.status(500).json({ error: 'Failed to fetch conversion funnel' });
  }
});

module.exports = router;
