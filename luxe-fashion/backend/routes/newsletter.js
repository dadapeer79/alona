// ============================================
// NEWSLETTER ROUTES - Subscription handling
// ============================================
const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const NewsletterSubscriber = require('../models/NewsletterSubscriber');

router.post('/subscribe', [
  body('email').isEmail().withMessage('Enter a valid email').normalizeEmail(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  const email = req.body.email.toLowerCase().trim();

  try {
    const existing = await NewsletterSubscriber.findOne({ email });

    if (existing) {
      existing.isActive = true;
      existing.subscribedAt = new Date();
      existing.unsubscribedAt = undefined;
      existing.source = existing.source || 'footer';
      await existing.save();

      return res.json({
        success: true,
        message: 'You are already on our list. Your subscription has been refreshed.',
      });
    }

    await NewsletterSubscriber.create({ email, source: 'footer' });

    return res.status(201).json({
      success: true,
      message: 'Thanks for subscribing. We will keep you updated.',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;