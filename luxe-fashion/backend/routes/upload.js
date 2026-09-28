// ============================================
// UPLOAD ROUTES - Cloudinary / Local fallback
// ============================================
const express = require('express');
const router = express.Router();
const path = require('path');
const { uploadProductImages, uploadBannerImage, uploadAvatar, deleteImage, hasCloudinary } = require('../config/cloudinary');
const { protect, adminOnly } = require('../middleware/auth');

// Convert local file path to a served URL
function fileUrl(file) {
  if (hasCloudinary) return file.path; // Cloudinary returns full URL in file.path
  // Local: build URL from filename
  const folder = path.basename(path.dirname(file.path));
  return `http://localhost:${process.env.PORT || 5000}/uploads/${folder}/${file.filename}`;
}

// ─── Upload product images (admin) ───────────
router.post('/products', protect, adminOnly, (req, res) => {
  uploadProductImages(req, res, (err) => {
    if (err) {
      console.error('❌ Upload error:', err);
      return res.status(400).json({ success: false, message: err.message });
    }
    try {
      console.log('📁 req.files:', req.files);
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ success: false, message: 'No files uploaded' });
      }
      const images = req.files.map(file => ({
        url: fileUrl(file),
        publicId: file.filename,
      }));
      console.log('✅ Images uploaded:', images);
      res.json({ success: true, images });
    } catch (e) {
      console.error('❌ Post-upload error:', e);
      res.status(500).json({ success: false, message: e.message });
    }
  });
});

// ─── Upload banner/hero image (admin) ────────
router.post('/banner', protect, adminOnly, (req, res) => {
  uploadBannerImage(req, res, (err) => {
    if (err) return res.status(400).json({ success: false, message: err.message });
    res.json({
      success: true,
      image: { url: fileUrl(req.file), publicId: req.file.filename }
    });
  });
});

// ─── Upload user avatar ───────────────────────
router.post('/avatar', protect, (req, res) => {
  uploadAvatar(req, res, async (err) => {
    if (err) return res.status(400).json({ success: false, message: err.message });
    const url = fileUrl(req.file);
    const User = require('../models/User');
    await User.findByIdAndUpdate(req.user._id, { avatar: url });
    res.json({ success: true, avatar: url });
  });
});

// ─── Delete image (admin) ─────────────────────
router.delete('/:publicId', protect, adminOnly, async (req, res) => {
  try {
    await deleteImage(decodeURIComponent(req.params.publicId));
    res.json({ success: true, message: 'Image deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
