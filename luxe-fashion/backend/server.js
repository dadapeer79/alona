// ============================================
// ALONA - Main Server Entry Point
// ============================================
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const passport = require('passport');
const rateLimit = require('express-rate-limit');
const MongoStore = require('connect-mongo');
const path = require('path');
require('dotenv').config();
require('dotenv').config({ path: path.join(__dirname, '.env.local') });
require('dotenv').config({ path: path.join(__dirname, '.env') });

// Import passport config
require('./config/passport');

// Import all route files
const authRoutes = require('./routes/auth');
const productRoutes = require('./routes/products');
const orderRoutes = require('./routes/orders');
const userRoutes = require('./routes/users');
const adminRoutes = require('./routes/admin');
const reviewRoutes = require('./routes/reviews');
const couponRoutes = require('./routes/coupons');
const uploadRoutes = require('./routes/upload');
const paymentRoutes = require('./routes/payment');
const contactRoutes = require('./routes/contact');
const newsletterRoutes = require('./routes/newsletter');
const analyticsRoutes = require('./routes/analytics');

// Import analytics middleware
const { analyticsMiddleware, errorTrackingMiddleware } = require('./middleware/analytics');

const app = express();

const explicitAllowedOrigins = [
  process.env.FRONTEND_URL,
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://alona.vercel.app',
].filter(Boolean);

const privateNetworkOriginPattern = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/;

const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  if (explicitAllowedOrigins.includes(origin)) return true;
  return process.env.NODE_ENV !== 'production' && privateNetworkOriginPattern.test(origin);
};

// ── Security Middleware ──────────────────────
app.use(helmet({
  crossOriginEmbedderPolicy: false,
  contentSecurityPolicy: false,
}));

// ── Rate Limiting ────────────────────────────
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200,
  message: { error: 'Too many requests, please try again later.' }
});
app.use('/api/', limiter);

// ── CORS Configuration ───────────────────────
app.use(cors({
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin)) return callback(null, true);
    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-visitor-id'],
}));

// ── Body Parsers ─────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use('/uploads', require('express').static(require('path').join(__dirname, 'public/uploads')));
app.use(cookieParser());
app.use(morgan('dev'));

// ── Session (for Passport OAuth) ────────────
app.use(session({
  secret: process.env.SESSION_SECRET || 'alona-secret-2024',
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({
    mongoUrl: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/alona',
    stringify: false,
  }),
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  }
}));

app.use(passport.initialize());
app.use(passport.session());

// ── Analytics Tracking Middleware ───────────
app.use(analyticsMiddleware);

// ── API Routes ───────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/coupons', couponRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/payment', paymentRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/newsletter', newsletterRoutes);

// ── Health Check ─────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// ── Root ─────────────────────────────────────
app.get('/', (req, res) => {
  res.json({ message: 'ALONA API - Running ✨' });
});

// ── 404 Handler ─────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Endpoint not found',
    path: req.originalUrl,
  });
});

// ── Global Error Handler ─────────────────────
app.use(errorTrackingMiddleware);

app.use((err, req, res, next) => {
  console.error('❌ Server Error:', err.stack || err.message);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// ── Start Server ─────────────────────────────
const PORT = process.env.PORT || 5000;

const MONGODB_FALLBACK_URI = 'mongodb://127.0.0.1:27017/alona';

const getMongoUris = () => {
  const isProduction = process.env.NODE_ENV === 'production';
  const uris = [];

  // Production: REQUIRE explicit MongoDB URI, no fallback allowed
  if (isProduction) {
    if (!process.env.MONGODB_URI) {
      throw new Error(
        '❌ MONGODB_URI environment variable is required in production. ' +
        'Set it in Render/Vercel environment variables to your MongoDB Atlas connection string.'
      );
    }
    uris.push(process.env.MONGODB_URI);
  } else {
    // Development: Try local first for convenience, then Atlas
    uris.push(MONGODB_FALLBACK_URI);
    if (process.env.MONGODB_URI) {
      uris.push(process.env.MONGODB_URI);
    }
  }

  return uris;
};

const { MongoMemoryServer } = require('mongodb-memory-server');
let mongoServer = null;

const connectMongo = async () => {
  let lastError = null;

  for (const uri of getMongoUris()) {
    try {
      await mongoose.connect(uri, {
        useNewUrlParser: true,
        useUnifiedTopology: true,
        serverSelectionTimeoutMS: process.env.NODE_ENV === 'production' ? 10000 : 3000,
        connectTimeoutMS: process.env.NODE_ENV === 'production' ? 10000 : 3000,
      });

      const source = uri === MONGODB_FALLBACK_URI ? 'local MongoDB' : 'MongoDB';
      console.log(`✅ ${source} Connected`);
      return;
    } catch (error) {
      lastError = error;
      const source = uri === MONGODB_FALLBACK_URI ? 'local MongoDB' : 'MongoDB Atlas';
      console.error(`❌ ${source} connection failed:`, error.message);
      await mongoose.disconnect().catch(() => {});
    }
  }

  if (process.env.NODE_ENV !== 'production') {
    console.log('⚠️ Falling back to in-memory MongoDB...');
    try {
      mongoServer = await MongoMemoryServer.create();
      const mongoUri = mongoServer.getUri();
      await mongoose.connect(mongoUri, {
        useNewUrlParser: true,
        useUnifiedTopology: true,
      });
      console.log(`✅ In-memory MongoDB Connected`);
      return;
    } catch (err) {
      console.error(`❌ In-memory MongoDB connection failed:`, err.message);
      lastError = err;
    }
  }

  throw lastError;
};

async function startServer() {
  try {
    const mongoUris = getMongoUris();
    await connectMongo();

    // ── MongoDB Event Listeners ──────────────
    mongoose.connection.on('disconnected', () => {
      console.warn('⚠️ MongoDB connection lost. Waiting to reconnect...');
    });

    mongoose.connection.on('reconnected', () => {
      console.log('✅ MongoDB reconnected');
    });

    mongoose.connection.on('error', (err) => {
      console.error('❌ MongoDB error:', err.message);
    });

    const server = app.listen(PORT, () => {
      console.log(`🚀 Alona Server running on port ${PORT}`);
      console.log(`📡 Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log('✨ Ready to accept requests\n');
    });

    // ── Graceful Shutdown ────────────────────
    const gracefulShutdown = async (signal) => {
      console.log(`\n📛 ${signal} received. Shutting down gracefully...`);
      
      server.close(async () => {
        console.log('🛑 HTTP server closed');
        
        try {
          await mongoose.disconnect();
          console.log('✅ MongoDB connection closed');
          if (mongoServer) {
            await mongoServer.stop();
            console.log('✅ In-memory MongoDB stopped');
          }
        } catch (err) {
          console.error('❌ Error closing MongoDB:', err.message);
        }
        
        process.exit(0);
      });

      // Force shutdown after 10 seconds
      setTimeout(() => {
        console.error('❌ Forced shutdown - graceful shutdown timeout');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  } catch (err) {
    console.error('❌ Server startup failed:', err.message);
    process.exit(1);
  }
}

// ── Global Unhandled Rejection Handler ───────
process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Unhandled Promise Rejection:', reason);
  console.error('Promise:', promise);
  // Log but don't crash - attempt to recover
});

// ── Global Uncaught Exception Handler ────────
process.on('uncaughtException', (err) => {
  console.error('❌ Uncaught Exception:', err.message);
  console.error('Stack:', err.stack);
  // Critical error - exit and let container restart
  process.exit(1);
});

// If run directly, start the server. When imported (e.g. by Vercel serverless wrapper),
// export the app and startServer so the wrapper can call startServer() if needed.
if (require.main === module) {
  startServer();
} else {
  module.exports = { app, startServer, connectMongo };
}
