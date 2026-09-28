const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config();
require('dotenv').config({ path: path.join(__dirname, '.env.local') });

(async () => {
  try {
    // Try local first, then Atlas
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/alona';
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
    console.log('\n✅ Connected to MongoDB\n');
    
    const Analytics = require('./models/Analytics');
    const count = await Analytics.countDocuments();
    const recent = await Analytics.find().sort({ createdAt: -1 }).limit(5).lean();
    
    console.log('📊 ANALYTICS DATA IN DATABASE:');
    console.log(`═══════════════════════════════════`);
    console.log(`Total Events Tracked: ${count}\n`);
    
    if (recent.length === 0) {
      console.log('(No events recorded yet)');
    } else {
      console.log('Recent Events:');
      recent.forEach((e, i) => {
        const time = new Date(e.createdAt).toLocaleString();
        console.log(`${i+1}. [${e.eventType}] Page: ${e.page} | Visitor: ${e.visitorId ? e.visitorId.slice(0,8) : 'unknown'} | ${time}`);
      });
    }
    console.log('\n✅ This is REAL data from your database!\n');
    
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
})();
