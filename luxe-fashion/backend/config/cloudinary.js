// ============================================
// CLOUDINARY CONFIG - Image Upload
// Falls back to local disk storage in dev
// ============================================
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const hasCloudinary = process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_CLOUD_NAME !== 'your-cloud-name';

// ─── Cloudinary setup (production) ────────────
let cloudinary;
if (hasCloudinary) {
  const cloudinaryLib = require('cloudinary').v2;
  const { CloudinaryStorage } = require('multer-storage-cloudinary');
  cloudinaryLib.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  cloudinary = cloudinaryLib;
}

// File filter - only images
const imageFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) cb(null, true);
  else cb(new Error('Only image files are allowed'), false);
};

// ─── Local disk storage (development fallback) ─
function localDiskStorage(folder) {
  const uploadPath = path.join(__dirname, '../public/uploads', folder);
  if (!fs.existsSync(uploadPath)) fs.mkdirSync(uploadPath, { recursive: true });

  return multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadPath),
    filename: (req, file, cb) => {
      const unique = Date.now() + '-' + Math.round(Math.random() * 1e6);
      cb(null, unique + path.extname(file.originalname));
    },
  });
}

// ─── multer instances ─────────────────────────
function makeUploader(folder, limits, isArray) {
  let storage;

  if (hasCloudinary) {
    const { CloudinaryStorage } = require('multer-storage-cloudinary');
    storage = new CloudinaryStorage({
      cloudinary,
      params: { folder: `alona/${folder}`, allowed_formats: ['jpg', 'jpeg', 'png', 'webp'] },
    });
  } else {
    storage = localDiskStorage(folder);
  }

  return multer({ storage, fileFilter: imageFilter, limits });
}

// For local uploads, convert diskStorage file to {url, publicId} shape
function localFileToUrl(file) {
  // file.path is absolute — convert to a web-accessible URL
  const relative = '/uploads/' + path.relative(
    path.join(__dirname, '../public'),
    file.path
  ).replace(/\\/g, '/');
  return { url: relative, publicId: file.filename };
}

// Patch: expose localFileToUrl so routes can use it if needed
exports.localFileToUrl = localFileToUrl;
exports.hasCloudinary = hasCloudinary;

exports.uploadProductImages = makeUploader('products', { fileSize: 5 * 1024 * 1024 }).array('images', 10);
exports.uploadBannerImage   = makeUploader('banners',  { fileSize: 10 * 1024 * 1024 }).single('image');
exports.uploadAvatar        = makeUploader('avatars',  { fileSize: 2 * 1024 * 1024 }).single('avatar');

exports.deleteImage = async (publicId) => {
  if (hasCloudinary) return cloudinary.uploader.destroy(publicId);
  // Local: delete the file
  const filePath = path.join(__dirname, '../public/uploads', publicId);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
};

exports.cloudinary = cloudinary;
