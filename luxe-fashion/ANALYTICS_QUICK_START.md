# Quick Start - Analytics System

## Install Dependencies (One Time Only)

```bash
# Frontend
cd d:\MY WEB\luxe-fashion\frontend
npm install recharts

# Backend - uuid already installed
cd d:\MY WEB\luxe-fashion\backend
npm install
```

## Start the System

### Terminal 1 - Backend
```bash
cd "d:\MY WEB\luxe-fashion\backend"
npm run dev
```

### Terminal 2 - Frontend
```bash
cd "d:\MY WEB\luxe-fashion\frontend"
npm run dev
```

## Access the Dashboard

1. Go to http://localhost:3000
2. Login as Admin
3. Click "Analytics" in the sidebar (📈 icon)
4. View all your website metrics!

## Files Created/Modified

### Backend
- ✅ `/backend/models/Analytics.js` - Event tracking
- ✅ `/backend/models/ErrorLog.js` - Error tracking
- ✅ `/backend/models/DailyStats.js` - Daily aggregates
- ✅ `/backend/middleware/analytics.js` - Tracking middleware
- ✅ `/backend/routes/analytics.js` - API endpoints
- ✅ `/backend/server.js` - Updated with middleware & routes

### Frontend
- ✅ `/frontend/components/admin/AnalyticsDashboard.js` - Dashboard UI
- ✅ `/frontend/pages/admin/analytics.js` - Admin analytics page
- ✅ `/frontend/components/admin/AdminLayout.js` - Added nav link
- ✅ `/frontend/package.json` - Added recharts dependency

## Dashboard Shows

### Real-Time Metrics
- 👁️ Page views (today & 7/30/90 days)
- 👤 Unique visitors
- 🔐 User logins & peak times
- ⚠️ Errors and error rates
- 📊 Website health/uptime

### Visualizations
- Hourly traffic chart (today)
- Daily traffic trends
- Login patterns and peaks
- Top visited pages
- Error breakdown by type

### Website Health
- Current status (Healthy/Degraded/Unhealthy)
- Uptime percentage
- Recent error count
- Error resolution tracking

## Customization Hints

### Track Custom Events
```javascript
const { trackEvent } = require('../middleware/analytics');
await trackEvent('purchase', userId, { amount: 99.99 });
```

### Add New Metrics
Edit `/backend/models/DailyStats.js` and add fields

### Change Data Retention
Edit `/backend/models/Analytics.js` - modify `expires` value

---

Everything is ready! Just install dependencies and start the servers.
