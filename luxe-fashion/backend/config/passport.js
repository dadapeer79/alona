// ============================================
// PASSPORT CONFIG - Google OAuth Strategy
// ============================================
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const User = require('../models/User');

const normalizeEmail = (value = '') => value.trim().toLowerCase();
const isAdminEmail = (email = '') => {
  const configured = normalizeEmail(process.env.ADMIN_EMAIL || '');
  return Boolean(configured) && normalizeEmail(email) === configured;
};

passport.use(new GoogleStrategy({
  clientID: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  callbackURL: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:5000/api/auth/google/callback',
  scope: ['profile', 'email']
},
async (accessToken, refreshToken, profile, done) => {
  try {
    const email = normalizeEmail(profile.emails[0]?.value || '');
    const googleEmailVerified = Boolean(profile._json?.email_verified);

    // Check if user already exists using googleId
    let user = await User.findOne({ googleId: profile.id });

    if (user) {
      // Update last login and any profile changes
      user.lastLogin = new Date();
      user.avatar = user.avatar || profile.photos[0]?.value;
      if (email && !user.email) user.email = email;
      user.loginMethod = 'google';
      user.googleVerified = true;
      user.emailVerified = user.emailVerified || googleEmailVerified;
      if (isAdminEmail(email || user.email)) user.role = 'admin';
      await user.save();
      return done(null, user);
    }

    // Check if user exists with same email
    if (email) {
      user = await User.findOne({ email });
      if (user) {
        user.googleId = profile.id;
        user.loginMethod = 'google';
        user.lastLogin = new Date();
        if (!user.avatar) user.avatar = profile.photos[0]?.value;
        user.googleVerified = true;
        user.emailVerified = user.emailVerified || googleEmailVerified;
        if (isAdminEmail(email || user.email)) user.role = 'admin';
        await user.save();
        return done(null, user);
      }
    }

    // Create new user from Google profile
    user = new User({
      googleId: profile.id,
      name: profile.displayName,
      email: email,
      avatar: profile.photos[0]?.value || '',
      loginMethod: 'google',
      emailVerified: googleEmailVerified,
      googleVerified: true,
      isActive: true,
      role: isAdminEmail(email) ? 'admin' : 'user',
    });
    await user.save();
    return done(null, user);

  } catch (error) {
    return done(error, null);
  }
}));

// Serialize user into session
passport.serializeUser((user, done) => {
  done(null, user._id);
});

// Deserialize user from session
passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id);
    done(null, user);
  } catch (err) {
    done(err, null);
  }
});
