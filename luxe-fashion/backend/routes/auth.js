// ============================================
// AUTH ROUTES
// ============================================
const express = require('express');
const router = express.Router();
const passport = require('passport');
const crypto = require('crypto');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const { generateToken, sendTokenResponse, protect } = require('../middleware/auth');
const { trackEvent, getClientIP, getSessionId } = require('../middleware/analytics');
const { sendOTP, verifyOTP } = require('../utils/otp');
const { sendPasswordResetOTP } = require('../utils/email');

const PASSWORD_RESET_EXPIRY_MINUTES = 10;
const PASSWORD_RESET_MAX_ATTEMPTS = 5;

const hashResetOtp = (email, otp) => crypto.createHash('sha256').update(`${email}:${otp}`).digest('hex');

const passwordRules = body('password')
  .isLength({ min: 8 }).withMessage('Password must be at least 8 characters long');

const hasRealGoogleOAuthConfig = () => {
  const clientId = process.env.GOOGLE_CLIENT_ID || '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || '';
  return Boolean(
    clientId &&
    clientSecret &&
    !/^your-|example|demo|test/i.test(clientId) &&
    !/^your-|example|demo|test/i.test(clientSecret)
  );
};

// ─── Google OAuth Login ──────────────────────
// Step 1: Redirect to Google
router.get('/google', (req, res, next) => {
  if (!hasRealGoogleOAuthConfig()) {
    return res.redirect(`${process.env.FRONTEND_URL}/login?error=google_config_missing`);
  }

  return passport.authenticate('google', { scope: ['profile', 'email'] })(req, res, next);
});

// ─── Email/Phone Password Registration ──────
router.post('/register', [
  body('name').trim().isLength({ min: 2 }).withMessage('Enter your name'),
  body('email').isEmail().withMessage('Enter a valid email').normalizeEmail(),
  body('phone').matches(/^[6-9]\d{9}$/).withMessage('Enter a valid 10-digit Indian phone number'),
  passwordRules,
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { name, email, phone, password } = req.body;

  try {
    const existingUser = await User.findOne({ $or: [{ email }, { phone }] });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'An account with this email or phone already exists. Use login or forgot password.',
      });
    }

    const user = await User.create({
      name,
      email,
      phone,
      password,
      loginMethod: 'email',
      lastLogin: new Date(),
    });

    await trackEvent(
      'login',
      user._id,
      { loginMethod: 'register_email_password' },
      {
        visitorId: req.headers['x-visitor-id'] || null,
        sessionId: getSessionId(req),
        ipAddress: getClientIP(req),
        userAgent: req.headers['user-agent'],
        page: '/register',
        endpoint: req.originalUrl,
        method: req.method,
      }
    );

    sendTokenResponse(user, 201, res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Email/Phone Password Login ─────────────
router.post('/login-password', [
  body('identifier').trim().notEmpty().withMessage('Enter your email or phone number'),
  body('password').notEmpty().withMessage('Enter your password'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { identifier, password } = req.body;
  const isPhone = /^[6-9]\d{9}$/.test(identifier);

  try {
    const user = await User.findOne(isPhone ? { phone: identifier } : { email: identifier.toLowerCase() }).select('+password');

    if (!user || !user.password) {
      return res.status(400).json({ success: false, message: 'No password account found. Use Google login or forgot password.' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Incorrect password. Use forgot password if needed.' });
    }

    user.lastLogin = new Date();
    user.loginMethod = 'email';
    await user.save();

    await trackEvent(
      'login',
      user._id,
      { loginMethod: 'email_password' },
      {
        visitorId: req.headers['x-visitor-id'] || null,
        sessionId: getSessionId(req),
        ipAddress: getClientIP(req),
        userAgent: req.headers['user-agent'],
        page: '/login',
        endpoint: req.originalUrl,
        method: req.method,
      }
    );

    sendTokenResponse(user, 200, res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Forgot Password via Email OTP ──────────
router.post('/forgot-password', [
  body('email').isEmail().withMessage('Enter a valid email').normalizeEmail(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { email } = req.body;

  try {
    const user = await User.findOne({ email });
    if (!user) {
      return res.json({ success: true, message: 'If that email exists, a reset OTP has been prepared.' });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    user.resetPasswordOtp = hashResetOtp(email, otp);
    user.resetPasswordOtpExpiry = new Date(Date.now() + PASSWORD_RESET_EXPIRY_MINUTES * 60 * 1000);
    user.resetPasswordOtpAttempts = 0;
    await user.save();

    const result = await sendPasswordResetOTP({ email, otp, name: user.name });
    return res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Reset Password via Email OTP ───────────
router.post('/reset-password', [
  body('email').isEmail().withMessage('Enter a valid email').normalizeEmail(),
  body('otp').isLength({ min: 6, max: 6 }).withMessage('Enter a valid 6-digit OTP'),
  passwordRules,
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { email, otp, password } = req.body;

  try {
    const user = await User.findOne({ email }).select('+password');
    if (!user || !user.resetPasswordOtp || !user.resetPasswordOtpExpiry) {
      return res.status(400).json({ success: false, message: 'Reset OTP not found. Request a new one.' });
    }

    if (user.resetPasswordOtpExpiry <= new Date()) {
      user.resetPasswordOtp = undefined;
      user.resetPasswordOtpExpiry = undefined;
      user.resetPasswordOtpAttempts = 0;
      await user.save();
      return res.status(400).json({ success: false, message: 'Reset OTP expired. Request a new one.' });
    }

    if ((user.resetPasswordOtpAttempts || 0) >= PASSWORD_RESET_MAX_ATTEMPTS) {
      user.resetPasswordOtp = undefined;
      user.resetPasswordOtpExpiry = undefined;
      user.resetPasswordOtpAttempts = 0;
      await user.save();
      return res.status(400).json({ success: false, message: 'Too many invalid attempts. Request a new OTP.' });
    }

    if (user.resetPasswordOtp !== hashResetOtp(email, otp)) {
      user.resetPasswordOtpAttempts = (user.resetPasswordOtpAttempts || 0) + 1;
      await user.save();
      return res.status(400).json({ success: false, message: 'Incorrect OTP.' });
    }

    user.password = password;
    user.emailVerified = true;
    user.loginMethod = 'email';
    user.resetPasswordOtp = undefined;
    user.resetPasswordOtpExpiry = undefined;
    user.resetPasswordOtpAttempts = 0;
    user.lastLogin = new Date();
    await user.save();

    await trackEvent(
      'login',
      user._id,
      { loginMethod: 'reset_password' },
      {
        visitorId: req.headers['x-visitor-id'] || null,
        sessionId: getSessionId(req),
        ipAddress: getClientIP(req),
        userAgent: req.headers['user-agent'],
        page: '/reset-password',
        endpoint: req.originalUrl,
        method: req.method,
      }
    );

    sendTokenResponse(user, 200, res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Step 2: Google callback
router.get('/google/callback',
  passport.authenticate('google', { session: false, failureRedirect: `${process.env.FRONTEND_URL}/login?error=google_failed` }),
  async (req, res) => {
    await trackEvent(
      'login',
      req.user._id,
      { loginMethod: 'google' },
      {
        visitorId: req.headers['x-visitor-id'] || null,
        sessionId: getSessionId(req),
        ipAddress: getClientIP(req),
        userAgent: req.headers['user-agent'],
        page: '/auth/callback',
        endpoint: req.originalUrl,
        method: req.method,
      }
    );

    // Generate JWT for the authenticated user
    const token = generateToken(req.user._id);
    // Redirect to frontend with token
    res.redirect(`${process.env.FRONTEND_URL}/auth/callback?token=${token}`);
  }
);

// ─── Phone OTP Login ─────────────────────────
// Step 1: Send OTP to phone number
router.post('/send-otp', [
  body('phone').matches(/^[6-9]\d{9}$/).withMessage('Enter a valid 10-digit Indian phone number'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { phone } = req.body;
  try {
    const result = await sendOTP(phone);
    res.json({ success: true, message: 'OTP sent successfully', ...result });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message || 'Failed to send OTP' });
  }
});

// Step 2: Verify OTP and login / register
router.post('/verify-otp', [
  body('phone').matches(/^[6-9]\d{9}$/).withMessage('Invalid phone number'),
  body('otp').isLength({ min: 6, max: 6 }).withMessage('Enter a valid 6-digit OTP'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

  const { phone, otp, name } = req.body;
  try {
    const verification = await verifyOTP(`+91${phone}`, otp);
    if (!verification.success) {
      return res.status(400).json({ success: false, message: verification.message });
    }

    // Find or create user
    let user = await User.findOne({ phone });
    if (!user) {
      user = new User({
        phone,
        name: name || 'User',
        loginMethod: 'phone',
        phoneVerified: true,
      });
      await user.save();
    }
    user.phoneVerified = true;
    user.lastLogin = new Date();
    await user.save();

    await trackEvent(
      'login',
      user._id,
      { loginMethod: 'phone_otp' },
      {
        visitorId: req.headers['x-visitor-id'] || null,
        sessionId: getSessionId(req),
        ipAddress: getClientIP(req),
        userAgent: req.headers['user-agent'],
        page: '/login',
        endpoint: req.originalUrl,
        method: req.method,
      }
    );

    sendTokenResponse(user, 200, res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Get Current User ─────────────────────────
router.get('/me', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate('wishlist', 'name images price');
    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Logout ──────────────────────────────────
router.post('/logout', protect, async (req, res) => {
  await trackEvent(
    'logout',
    req.user._id,
    { logout: true },
    {
      visitorId: req.headers['x-visitor-id'] || null,
      sessionId: getSessionId(req),
      ipAddress: getClientIP(req),
      userAgent: req.headers['user-agent'],
      page: '/logout',
      endpoint: req.originalUrl,
      method: req.method,
    }
  );

  res.clearCookie('token');
  res.json({ success: true, message: 'Logged out successfully' });
});

module.exports = router;
