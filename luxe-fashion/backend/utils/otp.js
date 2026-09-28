// ============================================
// OTP UTILITY - Twilio SMS
// ============================================
const crypto = require('crypto');
const twilio = require('twilio');
const User = require('../models/User');
const OtpCode = require('../models/OtpCode');

const OTP_EXPIRY_MINUTES = 10;
const OTP_RESEND_COOLDOWN_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 5;

const isPlaceholderValue = (value = '') => /^(your-|example|test|demo)/i.test(value) || /1234567890/.test(value);
const shouldExposeDevOtp = () => process.env.NODE_ENV !== 'production' && process.env.EXPOSE_DEV_OTP !== 'false';

// Lazy-initialize Twilio client only in production
const getClient = () => twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

const canSendSms = () => Boolean(
  process.env.TWILIO_ACCOUNT_SID &&
  process.env.TWILIO_AUTH_TOKEN &&
  process.env.TWILIO_PHONE_NUMBER &&
  !isPlaceholderValue(process.env.TWILIO_ACCOUNT_SID) &&
  !isPlaceholderValue(process.env.TWILIO_AUTH_TOKEN) &&
  !isPlaceholderValue(process.env.TWILIO_PHONE_NUMBER) &&
  process.env.DISABLE_SMS_OTP !== 'true'
);

const formatPhoneNumber = (phone) => phone.startsWith('+') ? phone : `+91${phone}`;
const hashOTP = (phone, otp) => crypto.createHash('sha256').update(`${phone}:${otp}`).digest('hex');

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Generate 6-digit OTP
const generateOTP = () => Math.floor(100000 + Math.random() * 900000).toString();

// Send OTP via Twilio SMS
exports.sendOTP = async (phone) => {
  const formattedPhone = formatPhoneNumber(phone);
  const otp = generateOTP();
  const now = new Date();
  const otpExpiry = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
  const existingOtp = await OtpCode.findOne({ phone: formattedPhone });

  if (existingOtp) {
    const secondsSinceLastSend = Math.floor((now - existingOtp.lastSentAt) / 1000);
    if (secondsSinceLastSend < OTP_RESEND_COOLDOWN_SECONDS) {
      throw createError(
        `Please wait ${OTP_RESEND_COOLDOWN_SECONDS - secondsSinceLastSend}s before requesting another OTP`,
        429
      );
    }
  }

  const phoneOnly = formattedPhone.replace('+91', '');
  let user = await User.findOne({ phone: phoneOnly });

  if (user) {
    user.otp = hashOTP(formattedPhone, otp);
    user.otpExpiry = otpExpiry;
    await user.save();
  }

  await OtpCode.findOneAndUpdate(
    { phone: formattedPhone },
    {
      phone: formattedPhone,
      otpHash: hashOTP(formattedPhone, otp),
      expiresAt: otpExpiry,
      lastSentAt: now,
      attempts: 0,
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  if (canSendSms()) {
    await getClient().messages.create({
      body: `Your ALONA OTP is: ${otp}. Valid for 10 minutes. Do not share.`,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: formattedPhone,
    });

    return {
      message: 'OTP sent to your phone number',
      resendAfter: OTP_RESEND_COOLDOWN_SECONDS,
      delivery: 'sms',
    };
  } else {
    console.warn('OTP SMS disabled or Twilio credentials are placeholders. Falling back to dev OTP.');
    console.log(`🔑 DEV OTP for ${formattedPhone}: ${otp}`);

    return {
      message: 'SMS is not configured. OTP is available only in the backend terminal for development.',
      resendAfter: OTP_RESEND_COOLDOWN_SECONDS,
      delivery: 'dev',
      ...(shouldExposeDevOtp() ? { devOtp: otp } : {}),
    };
  }
};

// Verify OTP
exports.verifyOTP = async (formattedPhone, otp) => {
  const phone = formatPhoneNumber(formattedPhone);
  const otpRecord = await OtpCode.findOne({ phone });

  if (!otpRecord) {
    return { success: false, message: 'OTP not found. Please request a new one.' };
  }

  if (otpRecord.expiresAt <= new Date()) {
    await OtpCode.deleteOne({ _id: otpRecord._id });
    return { success: false, message: 'OTP expired. Please request a new one.' };
  }

  if (otpRecord.attempts >= OTP_MAX_ATTEMPTS) {
    await OtpCode.deleteOne({ _id: otpRecord._id });
    return { success: false, message: 'Too many invalid attempts. Please request a new OTP.' };
  }

  const otpHash = hashOTP(phone, otp);
  if (otpRecord.otpHash !== otpHash) {
    otpRecord.attempts += 1;
    await otpRecord.save();
    return {
      success: false,
      message: otpRecord.attempts >= OTP_MAX_ATTEMPTS
        ? 'Too many invalid attempts. Please request a new OTP.'
        : 'Invalid OTP',
    };
  }

  await OtpCode.deleteOne({ _id: otpRecord._id });

  const phoneOnly = phone.replace('+91', '');
  const user = await User.findOne({ phone: phoneOnly });
  if (user && user.otp === otpHash && user.otpExpiry > new Date()) {
    user.otp = undefined;
    user.otpExpiry = undefined;
    await user.save();
  }

  return { success: true };
};
