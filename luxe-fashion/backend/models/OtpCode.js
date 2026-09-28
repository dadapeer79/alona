const mongoose = require('mongoose');

const otpCodeSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true, index: true },
  otpHash: { type: String, required: true },
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  lastSentAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
}, { timestamps: true });

module.exports = mongoose.model('OtpCode', otpCodeSchema);