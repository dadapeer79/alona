// ============================================
// EMAIL UTILITY - Nodemailer
// ============================================
const nodemailer = require('nodemailer');

const isPlaceholderValue = (value = '') => /^(your-|example|test|demo)/i.test(value);
const shouldExposeDevOtp = () => process.env.NODE_ENV !== 'production' && process.env.EXPOSE_DEV_OTP !== 'false';
const canSendEmail = () => Boolean(
  process.env.EMAIL_USER &&
  process.env.EMAIL_PASSWORD &&
  !isPlaceholderValue(process.env.EMAIL_USER) &&
  !isPlaceholderValue(process.env.EMAIL_PASSWORD)
);

// Create transporter
const transporter = nodemailer.createTransport({
  service: process.env.EMAIL_SERVICE || 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_APP_PASSWORD || process.env.EMAIL_PASSWORD,
  },
});

// Send order confirmation to customer
exports.sendOrderConfirmation = async (order) => {
  const itemsList = order.items.map(item =>
    `<tr>
      <td style="padding:8px;border-bottom:1px solid #eee">${item.name}</td>
      <td style="padding:8px;border-bottom:1px solid #eee">${item.size} / ${item.color || '-'}</td>
      <td style="padding:8px;border-bottom:1px solid #eee">${item.quantity}</td>
      <td style="padding:8px;border-bottom:1px solid #eee">₹${item.price}</td>
    </tr>`
  ).join('');

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#fff">
      <div style="background:#000;padding:30px;text-align:center">
        <h1 style="color:#c8ff00;font-size:28px;letter-spacing:4px;margin:0">ALONA</h1>
      </div>
      <div style="padding:30px">
        <h2 style="color:#000">Order Confirmed! 🎉</h2>
        <p>Hi ${order.userName},</p>
        <p>Your order <strong>#${order.orderId}</strong> has been placed successfully.</p>
        <table style="width:100%;border-collapse:collapse;margin:20px 0">
          <thead>
            <tr style="background:#f5f5f5">
              <th style="padding:10px;text-align:left">Product</th>
              <th style="padding:10px;text-align:left">Size/Color</th>
              <th style="padding:10px;text-align:left">Qty</th>
              <th style="padding:10px;text-align:left">Price</th>
            </tr>
          </thead>
          <tbody>${itemsList}</tbody>
        </table>
        <div style="text-align:right">
          <p><strong>Total: ₹${order.totalAmount}</strong></p>
        </div>
        <div style="background:#f9f9f9;padding:15px;border-radius:8px;margin-top:20px">
          <h4>Delivery Address</h4>
          <p>${order.shippingAddress.fullName}<br>
          ${order.shippingAddress.line1}, ${order.shippingAddress.city}<br>
          ${order.shippingAddress.state} - ${order.shippingAddress.pincode}</p>
        </div>
      </div>
      <div style="background:#000;padding:20px;text-align:center">
        <p style="color:#fff;margin:0;font-size:12px">© 2024 ALONA. All rights reserved.</p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: `"ALONA" <${process.env.EMAIL_USER}>`,
    to: order.userEmail,
    subject: `Order Confirmed - #${order.orderId} | ALONA`,
    html,
  });
};

// Send new order alert to admin
exports.sendAdminOrderAlert = async (order) => {
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
      <h2 style="background:#000;color:#fff;padding:20px;margin:0">🛒 New Order Alert</h2>
      <div style="padding:20px">
        <h3>Order ID: ${order.orderId}</h3>
        <p><strong>Customer:</strong> ${order.userName}</p>
        <p><strong>Email:</strong> ${order.userEmail}</p>
        <p><strong>Phone:</strong> ${order.userPhone}</p>
        <p><strong>Total:</strong> ₹${order.totalAmount}</p>
        <p><strong>Payment:</strong> ${order.paymentMethod.toUpperCase()} - ${order.paymentStatus}</p>
        <p><strong>Items:</strong> ${order.items.length}</p>
        <p><a href="${process.env.FRONTEND_URL}/admin/orders/${order._id}"
           style="background:#000;color:#fff;padding:10px 20px;text-decoration:none;border-radius:5px">
          View Order
        </a></p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: `"ALONA" <${process.env.EMAIL_USER}>`,
    to: process.env.ADMIN_EMAIL,
    subject: `🛍️ New Order: ${order.orderId} - ₹${order.totalAmount}`,
    html,
  });
};

exports.sendPasswordResetOTP = async ({ email, otp, name }) => {
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#fff">
      <div style="background:#000;padding:30px;text-align:center">
        <h1 style="color:#c8ff00;font-size:28px;letter-spacing:4px;margin:0">ALONA</h1>
      </div>
      <div style="padding:30px">
        <h2 style="color:#000;margin-top:0">Reset Your Password</h2>
        <p>Hi ${name || 'there'},</p>
        <p>Use the OTP below to reset your password. It is valid for 10 minutes.</p>
        <div style="margin:24px 0;padding:18px;border:1px solid #d7d7d7;border-radius:10px;text-align:center;background:#fafafa">
          <div style="font-size:28px;letter-spacing:10px;font-weight:700;color:#000">${otp}</div>
        </div>
        <p style="color:#666;font-size:14px">If you did not request this, you can ignore this email.</p>
      </div>
    </div>
  `;

  if (canSendEmail()) {
    await transporter.sendMail({
      from: `"ALONA" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: 'Password Reset OTP | ALONA',
      html,
    });

    return { message: 'Password reset OTP sent to your email', delivery: 'email' };
  }

  console.warn('Email OTP disabled or email credentials are placeholders. Falling back to dev OTP.');
  console.log(`📧 DEV RESET OTP for ${email}: ${otp}`);

  return {
    message: 'Email sending is not configured. Reset OTP is available only in the backend terminal for development.',
    delivery: 'dev',
    ...(shouldExposeDevOtp() ? { devOtp: otp } : {}),
  };
};
