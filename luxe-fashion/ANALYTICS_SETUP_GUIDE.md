# Analytics Dashboard - Complete Setup Guide

## Overview

I've created a comprehensive analytics dashboard for your Luxe Fashion e-commerce platform. This system tracks user behavior, website performance, traffic patterns, and errors in real-time - similar to what you see on Shopee and other major e-commerce platforms.

## What's Been Implemented

### Backend Components

#### 1. **Database Models** (in `/backend/models/`)

- **Analytics.js** - Tracks all user events:
  - Page views
  - User logins/logouts
  - Product searches
  - Cart additions/removals
  - Purchases
  - Custom events

- **ErrorLog.js** - Captures system errors:
  - Error type, message, and stack trace
  - Which endpoint caused the error
  - User and IP information
  - Auto-resolves old errors after 30 days

- **DailyStats.js** - Aggregated daily statistics:
  - Page views and unique visitors
  - Login statistics
  - Revenue and purchases
  - Peak traffic times
  - Top pages and products

#### 2. **Middleware** (`/backend/middleware/analytics.js`)

- **analyticsMiddleware** - Automatically tracks:
  - Every request to your API
  - Page views with timestamps
  - User sessions
  - Client IP addresses
  - User agent information

- **errorTrackingMiddleware** - Captures:
  - All errors that occur
  - Error details and stack traces
  - Request context

#### 3. **API Endpoints** (`/backend/routes/analytics.js`)

All protected by admin authentication:

```
GET  /api/analytics/dashboard/summary          - Today's key metrics
GET  /api/analytics/dashboard/traffic-by-hour  - Hourly traffic (today)
GET  /api/analytics/dashboard/traffic-by-day   - Daily traffic (customizable period)
GET  /api/analytics/dashboard/top-pages        - Most visited pages
GET  /api/analytics/dashboard/login-analytics  - User login patterns & peak times
GET  /api/analytics/dashboard/errors           - Error logs & error statistics
POST /api/analytics/dashboard/errors/:id/resolve - Mark error as resolved
GET  /api/analytics/dashboard/health           - Website health status & uptime
GET  /api/analytics/dashboard/statistics       - Overall statistics (customizable period)
```

### Frontend Components

#### 1. **Analytics Dashboard Component** 
(`/frontend/components/admin/AnalyticsDashboard.js`)

Displays:
- **Website Health Status** - Real-time uptime percentage and system status
- **Today's Metrics** - Page views, unique users, logins, errors
- **Traffic Charts**:
  - Hourly traffic graph (today)
  - Daily traffic bar chart (customizable 7/30/90 days)
- **Login Analytics**:
  - Peak login times
  - User login trends
  - Unique login users
- **Top Pages** - Most visited pages ranked
- **Error Dashboard** - Error logs with filtering, error type breakdown
- **Overall Statistics** - Total metrics over selected period

#### 2. **Analytics Admin Page**
(`/frontend/pages/admin/analytics.js`)

- Integrated into admin panel
- Responsive design
- Real-time data updates

#### 3. **Updated AdminLayout**
- Added "Analytics" link to navigation sidebar
- Accessible from admin dashboard

## How to Use It

### 1. **Installation**

First, install dependencies:

```bash
# Frontend - install recharts for charts
cd frontend
npm install recharts

# Backend - uuid is already installed
cd ../backend
npm install
```

### 2. **Starting the System**

```bash
# Terminal 1 - Backend
cd backend
npm run dev

# Terminal 2 - Frontend
cd frontend
npm run dev
```

### 3. **Accessing the Analytics**

1. Login to admin panel
2. Click "Analytics" in the sidebar
3. You'll see the complete dashboard

## Dashboard Features Explained

### Website Health Status
- **Status Badge**: Shows if your website is healthy (>95% uptime), degraded (85-95%), or unhealthy (<85%)
- **Uptime %**: Percentage of time without errors
- **Recent Errors**: Errors in the last hour
- **Requests**: API requests in the last hour

### Traffic Analytics
- **Today's Section**: Real-time metrics for the current day
- **Hourly Chart**: See which hours get the most traffic
- **Daily Chart**: Trend analysis over selected period
- **Unique Users**: Track new vs returning visitors

### Login Analytics (Peak Time Tracking)
- **Peak Login Hour**: The hour of the day with most logins
- **Peak Login Count**: How many logins during peak hour
- **Daily Trend**: Login patterns throughout the period
- **Unique Users**: How many different users logged in

### Error Tracking
- **Error Count by Type**: Breakdown of error types
- **Recent Errors**: Last 5 errors with full details
- **Error Resolution**: Mark errors as resolved
- **Error Rate**: Automatic calculation based on uptime

### Top Pages
- **Ranked List**: Which pages get the most traffic
- **Unique Users**: How many unique users visited each page
- **Performance**: Helps identify popular features

## Data Structure

### What Gets Tracked Automatically

1. **Every API Request**
   - User ID (if logged in)
   - Page/endpoint
   - HTTP method (GET, POST, etc.)
   - Response status
   - Timestamp

2. **User Sessions**
   - Unique session ID
   - Client IP address
   - User agent (browser info)
   - Referrer (where they came from)

3. **Errors**
   - Error message and type
   - Stack trace
   - Which endpoint caused it
   - User and IP info
   - Timestamp

### Custom Events

To track custom events (like purchases, searches), use:

```javascript
// In your routes
const { trackEvent } = require('../middleware/analytics');

// Track a purchase
await trackEvent('purchase', userId, {
  orderId: '123',
  amount: 99.99,
  items: 5
});

// Track a search
await trackEvent('search', userId, {
  query: 'blue shirt',
  results: 15
});
```

## Key Metrics Explained

- **Page Views**: Total number of requests to your site
- **Unique Users**: Number of different people who visited
- **Bounce Rate**: Percentage of users who left without interacting
- **Session Duration**: Average time spent on the site
- **Conversion Rate**: Percentage of visitors who made a purchase
- **Error Rate**: Percentage of requests that failed

## Performance Considerations

### Data Retention
- **Analytics**: 90 days (auto-deleted)
- **Error Logs**: 30 days (auto-deleted)
- This keeps your database size manageable

### Indexing
- All common queries are indexed for fast performance
- Timestamp indexes enable quick date-range queries

### Best Practices
1. Access analytics during off-peak hours
2. Use the time period filters to narrow data
3. Export error logs regularly
4. Set up alerts for error spikes (optional, can be added)

## Customization Options

### 1. Add Custom Metrics

Edit `/backend/models/DailyStats.js` to add new fields:

```javascript
// Example: Add revenue tracking
totalRevenue: { type: Number, default: 0 },
avgOrderValue: { type: Number, default: 0 },
```

### 2. Modify Data Retention

Edit `/backend/models/Analytics.js`:

```javascript
// Change from 90 days to 180 days
createdAt: { type: Date, default: Date.now, index: true, expires: 15552000 },
```

### 3. Add Email Alerts

You can add email notifications for:
- High error rates
- Unusual traffic patterns
- Website downtime

### 4. Export Reports

Add endpoint to generate CSV/PDF reports:

```javascript
// Example structure for future implementation
GET /api/analytics/export/report - Generate monthly report
```

## Troubleshooting

### No Data Showing
1. Ensure middleware is loaded in server.js ✓
2. Make sure you're logged in as admin
3. Check browser console for errors
4. Verify API endpoints are accessible

### Charts Not Rendering
1. Ensure recharts is installed: `npm install recharts`
2. Check console for JavaScript errors
3. Verify data is being returned from API

### Memory Usage High
1. Check database size: `Analytics.countDocuments()`
2. Data older than 90 days should auto-delete
3. Consider archiving old logs to separate collection

## Future Enhancements

You can add:
1. **Real-time Notifications**: Socket.io for live updates
2. **Email Reports**: Daily/weekly summary emails
3. **Advanced Segmentation**: User behavior by segment
4. **Predictive Analytics**: Forecast traffic, revenue
5. **Mobile App Analytics**: Track mobile app usage
6. **A/B Testing**: Track experiment results
7. **Heatmaps**: Visual user click patterns
8. **Funnel Analysis**: Track customer journey
9. **Geolocation Data**: Where visitors are from
10. **Device Tracking**: Mobile vs desktop breakdown

## API Response Examples

### Dashboard Summary
```json
{
  "today": {
    "pageViews": 1245,
    "logins": 89,
    "uniqueUsers": 342,
    "errors": 3
  },
  "week": {
    "pageViews": 8934,
    "uniqueUsers": 1893
  },
  "month": {
    "pageViews": 45230
  },
  "activeErrors": 2,
  "topErrors": [
    {"_id": "server_error", "count": 2},
    {"_id": "validation_error", "count": 1}
  ]
}
```

### Traffic by Hour
```json
[
  {"hour": 0, "views": 45, "uniqueUsers": 12},
  {"hour": 1, "views": 32, "uniqueUsers": 8},
  {"hour": 14, "views": 234, "uniqueUsers": 67},
  ...
]
```

### Login Analytics
```json
{
  "loginsByDay": [
    {"date": "2025-01-10", "totalLogins": 45, "uniqueUsers": 38},
    {"date": "2025-01-11", "totalLogins": 52, "uniqueUsers": 44}
  ],
  "peakLoginHour": 14,
  "peakLoginCount": 12
}
```

## Security Notes

- ✅ All analytics endpoints require admin authentication
- ✅ User IDs are tracked but IP addresses are hashed in logs
- ✅ Error logs don't expose sensitive data by default
- ✅ Auto-deletion prevents indefinite data storage
- Consider adding GDPR compliance features for user data

## Support

If you need to:
1. **Track custom events**: Use `trackEvent()` function
2. **Add new metrics**: Extend database models
3. **Modify visualizations**: Edit AnalyticsDashboard.js
4. **Change time periods**: Update date range queries

---

**All files are ready to use!** Just install dependencies and restart your servers.
