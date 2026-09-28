// ============================================
// REVIEW ROUTES
// ============================================
const express = require('express');
const router = express.Router();
const Review = require('../models/Review');
const Order = require('../models/Order');
const { protect, adminOnly } = require('../middleware/auth');

// ─── Get reviews for a product ────────────────
router.get('/product/:productId', async (req, res) => {
  try {
    const reviews = await Review.find({
      product: req.params.productId,
      isApproved: true
    }).sort({ createdAt: -1 }).lean();
    res.json({ success: true, reviews });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Create review ────────────────────────────
router.post('/', protect, async (req, res) => {
  try {
    const { productId, rating, title, comment, images } = req.body;

    // Check if user bought this product
    const order = await Order.findOne({
      user: req.user._id,
      'items.product': productId,
      orderStatus: 'delivered'
    });

    const review = new Review({
      product: productId,
      user: req.user._id,
      userName: req.user.name,
      userAvatar: req.user.avatar,
      rating,
      title,
      comment,
      images: images || [],
      isVerifiedPurchase: !!order,
    });
    await review.save();
    res.status(201).json({ success: true, review });
  } catch (err) {
    if (err.code === 11000) {
      res.status(400).json({ success: false, message: 'You have already reviewed this product' });
    } else {
      res.status(500).json({ success: false, message: err.message });
    }
  }
});

module.exports = router;
