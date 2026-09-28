// Admin password reset script
// Usage:
//   node scripts/resetAdminPass.js "NewPassword123!"   ← set a specific password
//   node scripts/resetAdminPass.js                     ← use ADMIN_PASSWORD from .env
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

async function run() {
  // Accept password from CLI arg first, fall back to .env
  const newPassword = process.argv[2] || process.env.ADMIN_PASSWORD;

  if (!newPassword) {
    console.error('❌ No password provided.');
    console.error('   Usage: node scripts/resetAdminPass.js "YourNewPassword123!"');
    console.error('   Or set ADMIN_PASSWORD in backend/.env and run without arguments.');
    process.exit(1);
  }

  if (newPassword.length < 8) {
    console.error('❌ Password must be at least 8 characters.');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/alona');
  console.log('Connected to MongoDB');

  const User = require('../models/User');
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@alona.in').toLowerCase();
  const hash = await bcrypt.hash(newPassword, 12);

  const result = await User.updateOne(
    { email: adminEmail },
    { $set: { password: hash, loginMethod: 'email' } }
  );

  if (result.matchedCount === 0) {
    console.error(`❌ No admin user found with email: ${adminEmail}`);
    console.error('   Run "node scripts/createAdmin.js" first to create the admin account.');
    await mongoose.disconnect();
    process.exit(1);
  }
  console.log('Update result:', result);

  const user = await User.findOne({ email: adminEmail }).select('+password');
  const ok = await bcrypt.compare(newPassword, user.password);
  if (ok) {
    console.log('\n✅ Password successfully reset.');
    console.log(`   Email   : ${adminEmail}`);
    console.log(`   Password: ${newPassword}`);
    console.log('\n👉 Log in at /login → "Login" tab → use your email + new password.\n');
  } else {
    console.error('❌ Verification failed — something went wrong.');
  }

  await mongoose.disconnect();
  process.exit(0);
}

run().catch(err => { console.error(err); process.exit(1); });
