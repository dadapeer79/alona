// ============================================
// CREATE ADMIN USER SCRIPT
// Run: node scripts/createAdmin.js
// ============================================
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const User = require('../models/User');

const ADMIN_NAME  = 'Admin';
const ADMIN_PHONE = process.env.ADMIN_PHONE;
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

async function createAdmin() {
  try {
    if (!ADMIN_PHONE || !/^[6-9]\d{9}$/.test(ADMIN_PHONE)) {
      throw new Error('Set a valid 10-digit ADMIN_PHONE in backend/.env before running this script');
    }

    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/alona');
    console.log('✅ Connected to MongoDB');

    // Check if user already exists
    let user = await User.findOne({ $or: [{ phone: ADMIN_PHONE }, ...(ADMIN_EMAIL ? [{ email: ADMIN_EMAIL.toLowerCase() }] : [])] });

    if (user) {
      user.role = 'admin';
      user.phone = ADMIN_PHONE;
      if (ADMIN_EMAIL) {
        user.email = ADMIN_EMAIL.toLowerCase();
        user.emailVerified = true;
      }
      if (ADMIN_PASSWORD) {
        user.password = ADMIN_PASSWORD;
        user.loginMethod = 'email';
      }
      user.phoneVerified = true;
      await user.save();
      console.log(`✅ User ${user.name} (${ADMIN_PHONE}) promoted to admin`);
    } else {
      user = await User.create({
        name: ADMIN_NAME,
        phone: ADMIN_PHONE,
        email: ADMIN_EMAIL ? ADMIN_EMAIL.toLowerCase() : undefined,
        password: ADMIN_PASSWORD || undefined,
        role: 'admin',
        loginMethod: ADMIN_PASSWORD ? 'email' : 'phone',
        emailVerified: Boolean(ADMIN_EMAIL),
        phoneVerified: true,
      });
      console.log(`✅ Admin user created — Phone: ${ADMIN_PHONE}`);
    }

    console.log('\n📋 Admin user details:');
    console.log(`   Name  : ${user.name}`);
    console.log(`   Email : ${user.email || '—'}`);
    console.log(`   Phone : ${user.phone}`);
    console.log(`   Role  : ${user.role}`);
    if (ADMIN_PASSWORD && ADMIN_EMAIL) {
      console.log(`\n👉 Now log in at http://localhost:3000/login with email: ${ADMIN_EMAIL}`);
      console.log('   Use the password from ADMIN_PASSWORD in backend/.env\n');
    } else {
      console.log('\n👉 Now log in at http://localhost:3000/login with phone:', ADMIN_PHONE);
      console.log('   Enter any 6-digit OTP shown in the backend terminal (DEV mode)\n');
    }

  } catch (err) {
    console.error('❌ Error:', err.message);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

createAdmin();
