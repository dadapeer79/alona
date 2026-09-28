// One-time script: Update admin email + password, resolve phone duplicates
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

async function run() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/alona');
  console.log('Connected to MongoDB\n');

  const User = require('../models/User');

  const PHONE = process.env.ADMIN_PHONE;
  const NEW_EMAIL = (process.env.ADMIN_EMAIL || '').toLowerCase();
  const NEW_PASSWORD = process.env.ADMIN_PASSWORD;

  // Find all candidates
  const candidates = await User.find({
    $or: [
      { phone: PHONE },
      { email: 'admin@alona.in' },
      { email: NEW_EMAIL },
    ]
  }).select('_id name email phone role createdAt');

  console.log('Users matching phone or known admin emails:');
  console.log(JSON.stringify(candidates, null, 2));

  if (candidates.length === 0) {
    console.log('\nNo matching users found. Run createAdmin.js first.');
    await mongoose.disconnect();
    process.exit(1);
  }

  const existingEmailUser = candidates.find(u => u.email === NEW_EMAIL);
  const oldAdmin = candidates.find(u => u.role === 'admin');

  let admin;

  if (existingEmailUser) {
    // The target email already belongs to another user — promote that user to admin
    admin = existingEmailUser;
    console.log(`\n➡️  Promoting existing user "${admin.name}" (${admin.email}) to admin.`);

    // Demote/delete the old admin account if it's different
    if (oldAdmin && String(oldAdmin._id) !== String(admin._id)) {
      await User.deleteOne({ _id: oldAdmin._id });
      console.log(`🗑️  Removed old admin account: ${oldAdmin.email}`);
    }

    // Clear the phone from any other user holding it
    const phoneHolder = candidates.find(u => u.phone === PHONE && String(u._id) !== String(admin._id));
    if (phoneHolder) {
      await User.updateOne({ _id: phoneHolder._id }, { $unset: { phone: 1 } });
      console.log(`⚠️  Removed phone ${PHONE} from: ${phoneHolder.email || phoneHolder._id}`);
    }
  } else {
    admin = oldAdmin || candidates[0];
  }

  // Update the chosen admin record
  const hash = await bcrypt.hash(NEW_PASSWORD, 12);
  await User.updateOne(
    { _id: admin._id },
    {
      $set: {
        email: NEW_EMAIL,
        phone: PHONE,
        password: hash,
        role: 'admin',
        loginMethod: 'email',
        emailVerified: true,
        phoneVerified: true,
      }
    }
  );

  // Verify
  const updated = await User.findById(admin._id).select('+password');
  const ok = await bcrypt.compare(NEW_PASSWORD, updated.password);

  console.log('\n✅ Admin updated successfully:');
  console.log(`   Email   : ${updated.email}`);
  console.log(`   Phone   : ${updated.phone}`);
  console.log(`   Role    : ${updated.role}`);
  console.log(`   Password matches: ${ok}`);
  console.log(`\n👉 Log in at /login with email: ${NEW_EMAIL}\n`);

  await mongoose.disconnect();
  process.exit(0);
}

run().catch(err => { console.error('❌', err.message); process.exit(1); });
