// ============================================
// PAYMENT ROUTES - UPI
// ============================================
const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');

// ─── Get UPI payment details ─────────────────
router.get('/upi-details', async (req, res) => {
  const codAdvanceAmount = Math.max(Number(process.env.COD_ADVANCE_AMOUNT || 100), 0);
  res.json({
    success: true,
    upiId: process.env.UPI_ID || 'alona@upi',
    upiName: process.env.UPI_NAME || 'ALONA',
    qrImageUrl: process.env.UPI_QR_IMAGE_URL || '',
    codAdvanceAmount,
    // QR code can be generated dynamically in frontend or shown from UPI_QR_IMAGE_URL
  });
});

// ─── Generate UPI deep link ───────────────────
router.post('/generate-upi-link', protect, async (req, res) => {
  try {
    const { orderId, amount } = req.body;
    const upiId = process.env.UPI_ID || 'alona@upi';
    const name = encodeURIComponent(process.env.UPI_NAME || 'ALONA');
    const note = encodeURIComponent(`Order ${orderId}`);

    // Standard UPI deep link format
    const upiLink = `upi://pay?pa=${upiId}&pn=${name}&am=${amount}&cu=INR&tn=${note}`;

    // App-specific deep links
    const links = {
      upiLink,
      gpay: `tez://upi/pay?pa=${upiId}&pn=${name}&am=${amount}&cu=INR&tn=${note}`,
      phonepe: `phonepe://pay?pa=${upiId}&pn=${name}&am=${amount}&cu=INR&tn=${note}`,
      paytm: `paytmmp://upi-payment?pa=${upiId}&pn=${name}&am=${amount}&cu=INR&tn=${note}`,
    };

    res.json({ success: true, ...links, upiId, amount: Number(amount) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
