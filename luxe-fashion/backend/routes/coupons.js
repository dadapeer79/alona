// ============================================
// COUPON ROUTES
// ============================================
const express = require('express');
const router = express.Router();
const Coupon = require('../models/Coupon');
const { protect, adminOnly } = require('../middleware/auth');

// ─── Validate coupon ─────────────────────────
router.post('/validate', protect, async (req, res) => {
  try {
    const { code, orderAmount } = req.body;
    const coupon = await Coupon.findOne({ code: code.toUpperCase() });
    if (!coupon) return res.status(404).json({ success: false, message: 'Invalid coupon code' });

    const validation = coupon.isValid(orderAmount, req.user._id);
    if (!validation.valid) return res.status(400).json({ success: false, message: validation.message });

    // Check per-user limit
    const userUseCount = coupon.usedBy.filter(id => id.toString() === req.user._id.toString()).length;
    if (coupon.perUserLimit && userUseCount >= coupon.perUserLimit) {
      return res.status(400).json({ success: false, message: 'You have already used this coupon' });
    }

    // Calculate discount
    let discountValue = 0;
    if (coupon.discountType === 'percentage') {
      discountValue = (orderAmount * coupon.discountValue) / 100;
      if (coupon.maxDiscount) discountValue = Math.min(discountValue, coupon.maxDiscount);
    } else {
      discountValue = coupon.discountValue;
    }

    res.json({
      success: true,
      coupon: { code: coupon.code, discountType: coupon.discountType, discountValue: coupon.discountValue },
      discount: Math.round(discountValue)
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Admin: Create coupon ─────────────────────
router.post('/', protect, adminOnly, async (req, res) => {
  try {
    const coupon = new Coupon(req.body);
    await coupon.save();
    res.status(201).json({ success: true, coupon });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ─── Admin: Get all coupons ───────────────────
router.get('/', protect, adminOnly, async (req, res) => {
  try {
    const coupons = await Coupon.find().sort({ createdAt: -1 });
    res.json({ success: true, coupons });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Admin: Delete coupon ─────────────────────
router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    await Coupon.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Coupon deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
