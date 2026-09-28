// ============================================
// CONTACT ROUTE - Send user messages to admin email
// ============================================
const express = require('express');
const router = express.Router();
const nodemailer = require('nodemailer');
const rateLimit = require('express-rate-limit');

// Strict rate limit: max 5 messages per 15 mins per IP
const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: 'Too many messages. Please wait 15 minutes before trying again.' },
});

router.post('/', contactLimiter, async (req, res) => {
  const { name, email, subject, message } = req.body;

  // Validate required fields
  if (!name || !email || !message) {
    return res.status(400).json({ error: 'Name, email, and message are required.' });
  }

  // Validate email format
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ error: 'Invalid email address.' });
  }

  // Sanitize inputs to prevent injection
  const safeName    = String(name).slice(0, 100).replace(/[<>]/g, '');
  const safeEmail   = String(email).slice(0, 200);
  const safeSubject = String(subject || 'General Inquiry').slice(0, 200).replace(/[<>]/g, '');
  const safeMessage = String(message).slice(0, 2000).replace(/[<>]/g, '');
  // Send contact queries only to the dedicated support mailbox.
  const recipient = process.env.SUPPORT_EMAIL;

  if (!recipient) {
    return res.status(500).json({ error: 'Support email is not configured.' });
  }

  try {
    const transporter = nodemailer.createTransport({
      service: process.env.EMAIL_SERVICE || 'gmail',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_APP_PASSWORD || process.env.EMAIL_PASSWORD,
      },
    });

    await transporter.sendMail({
      from: `"ALONA Store" <${process.env.EMAIL_USER}>`,
      to: recipient,
      replyTo: safeEmail,
      subject: `[ALONA Contact] ${safeSubject}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#ffffff">
          <div style="background:#000000;padding:28px;text-align:center">
            <h1 style="color:#c8ff00;font-size:26px;letter-spacing:6px;margin:0">ALONA</h1>
            <p style="color:rgba(255,255,255,0.5);margin:6px 0 0;font-size:12px;letter-spacing:2px">NEW CONTACT MESSAGE</p>
          </div>
          <div style="padding:32px;background:#f8f8f8">
            <table style="width:100%;border-collapse:collapse;background:#fff;border-radius:8px;overflow:hidden">
              <tr style="background:#f0f0f0">
                <td style="padding:12px 16px;font-weight:bold;font-size:13px;color:#333;width:90px">From</td>
                <td style="padding:12px 16px;font-size:13px;color:#000">${safeName}</td>
              </tr>
              <tr>
                <td style="padding:12px 16px;font-weight:bold;font-size:13px;color:#333;border-top:1px solid #eee">Email</td>
                <td style="padding:12px 16px;font-size:13px;border-top:1px solid #eee"><a href="mailto:${safeEmail}" style="color:#0066cc">${safeEmail}</a></td>
              </tr>
              <tr style="background:#f0f0f0">
                <td style="padding:12px 16px;font-weight:bold;font-size:13px;color:#333;border-top:1px solid #eee">Subject</td>
                <td style="padding:12px 16px;font-size:13px;border-top:1px solid #eee">${safeSubject}</td>
              </tr>
            </table>
            <div style="margin-top:20px;padding:20px;background:#fff;border-radius:8px;border-left:4px solid #c8ff00">
              <p style="font-weight:bold;margin:0 0 10px;font-size:13px;color:#333;">Message:</p>
              <p style="white-space:pre-line;margin:0;font-size:14px;color:#444;line-height:1.6">${safeMessage}</p>
            </div>
          </div>
          <div style="text-align:center;padding:16px;color:#999;font-size:11px;background:#fff;border-top:1px solid #eee">
            Hit <strong>Reply</strong> to respond directly to ${safeName} at ${safeEmail}
          </div>
        </div>
      `,
    });

    res.json({ success: true, message: 'Your message has been sent! We\'ll get back to you within 24 hours.' });
  } catch (err) {
    console.error('Contact email error:', err.message);
    if (err?.code === 'EAUTH') {
      return res.status(500).json({
        error: 'Email login failed. Gmail requires an app password. Set EMAIL_APP_PASSWORD in backend/.env and restart the server.',
      });
    }
    // Dev-friendly fallback: when EXPOSE_DEV_EMAIL=true, don't fail the form — log the message and return success
    if (process.env.EXPOSE_DEV_EMAIL === 'true') {
      console.warn('EXPOSE_DEV_EMAIL enabled — logging contact payload instead of failing');
      console.log({ from: safeName, email: safeEmail, subject: safeSubject, message: safeMessage, recipient });
      return res.json({ success: true, message: 'Message recorded (dev mode). Check server logs for details.' });
    }
    res.status(500).json({ error: 'Failed to send message. Please try again later.' });
  }
});

module.exports = router;
