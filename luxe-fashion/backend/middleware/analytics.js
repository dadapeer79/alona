// ============================================
// ANALYTICS TRACKING MIDDLEWARE
// ============================================
const Analytics = require('../models/Analytics');
const ErrorLog = require('../models/ErrorLog');
const uuid = require('uuid');

// Generate or retrieve session ID
const getSessionId = (req) => {
  if (!req.sessionID) {
    req.sessionID = uuid.v4();
  }
  return req.sessionID;
};

// Get client IP
const getClientIP = (req) => {
  return (
    req.headers['x-forwarded-for']?.split(',')[0].trim() ||
    req.socket.remoteAddress ||
    'unknown'
  );
};

// Middleware to track page views and events
const analyticsMiddleware = async (req, res, next) => {
  const sessionId = getSessionId(req);
  const ipAddress = getClientIP(req);
  const visitorId = req.headers['x-visitor-id'] || null;

  // Skip tracking for health checks and static files
  if (
    req.path === '/health' ||
    req.path === '/ping' ||
    req.path.startsWith('/static') ||
    req.path.startsWith('/public') ||
    req.path.match(/\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$/) ||
    req.path.startsWith('/api/analytics')
  ) {
    return next();
  }

  // Store analytics data in response
  res.on('finish', async () => {
    try {
      const analyticsData = {
        eventType: 'api_request',
        userId: req.user?._id || null,
        visitorId,
        sessionId,
        page: req.path,
        endpoint: req.originalUrl,
        method: req.method,
        ipAddress,
        userAgent: req.headers['user-agent'],
        referrer: req.headers['referer'] || null,
        statusCode: res.statusCode,
      };

      // Only track successful requests and errors (not redirects)
      if (res.statusCode < 400 || res.statusCode === 401 || res.statusCode === 403) {
        await Analytics.create(analyticsData);
      }
    } catch (error) {
      console.error('Analytics tracking error:', error);
    }
  });

  next();
};

// Middleware to track errors
const errorTrackingMiddleware = (err, req, res, next) => {
  const ipAddress = getClientIP(req);

  // Log error to database
  (async () => {
    try {
      await ErrorLog.create({
        errorType: 'server_error',
        message: err.message,
        stack: err.stack,
        code: err.code,
        statusCode: err.statusCode || 500,
        endpoint: req.originalUrl,
        method: req.method,
        userId: req.user?._id || null,
        ipAddress,
        userAgent: req.headers['user-agent'],
        metadata: {
          body: req.body,
          query: req.query,
          params: req.params,
        },
      });
    } catch (dbError) {
      console.error('Error logging failed:', dbError);
    }
  })();

  next(err);
};

// Event tracking utility
const trackEvent = async (eventType, userId, metadata = {}, options = {}) => {
  try {
    await Analytics.create({
      eventType,
      userId,
      metadata,
      visitorId: options.visitorId || null,
      sessionId: options.sessionId || uuid.v4(),
      ipAddress: options.ipAddress,
      userAgent: options.userAgent,
      page: options.page,
      endpoint: options.endpoint,
      method: options.method,
      referrer: options.referrer,
    });
  } catch (error) {
    console.error('Event tracking error:', error);
  }
};

module.exports = {
  analyticsMiddleware,
  errorTrackingMiddleware,
  trackEvent,
  getSessionId,
  getClientIP,
};
