// ============================================
// POST /api/upload/products
// Authenticated admin-only image upload endpoint for ALONA products,
// wholesale items, and customization blanks/showcases.
// Validates extension, MIME type, binary magic bytes (JPG/PNG/WebP),
// max byte size (<= 10 MB), and writes unique paths to `media` bucket.
// ============================================
import crypto from 'crypto';
import { supabaseAdmin, requireAdmin } from '../../../lib/supabaseAdmin';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '16mb',
    },
  },
};

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_FOLDERS = new Set(['products', 'wholesale', 'customization', 'banners', 'stores', 'general']);
const PRODUCT_MIME_EXT = new Map([
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);
const PRODUCT_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

function detectProductImageMagic(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }

  return null;
}

async function processAndUploadOne({ dataBase64, contentType, fileName, folder }) {
  if (!dataBase64 || typeof dataBase64 !== 'string') {
    throw new Error('Image payload (dataBase64) is required.');
  }

  const rawName = typeof fileName === 'string' ? fileName.trim() : 'image.jpg';
  const extFromName = rawName.includes('.') ? rawName.split('.').pop().toLowerCase() : '';
  if (extFromName && !PRODUCT_EXTENSIONS.has(extFromName)) {
    throw new Error(`Unsupported file extension ".${extFromName}". Use JPG, JPEG, PNG, or WebP.`);
  }

  const mime = typeof contentType === 'string' ? contentType.toLowerCase().trim() : '';
  if (mime && !PRODUCT_MIME_EXT.has(mime)) {
    throw new Error(`Unsupported MIME type "${mime}". Use JPG, JPEG, PNG, or WebP.`);
  }

  const stripped = dataBase64.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '').trim();
  const buffer = Buffer.from(stripped, 'base64');

  if (!buffer.length || buffer.length > MAX_FILE_BYTES) {
    throw new Error('Image size must be between 1 byte and 10 MB.');
  }

  const detected = detectProductImageMagic(buffer);
  if (!detected) {
    throw new Error(`Invalid or corrupted image content${rawName ? ` (${rawName})` : ''}. Only valid JPG, PNG, or WebP files are accepted.`);
  }

  if (mime) {
    const expectedFromMime = PRODUCT_MIME_EXT.get(mime);
    if (expectedFromMime && expectedFromMime !== detected.ext) {
      throw new Error(`File signature (${detected.ext.toUpperCase()}) does not match MIME type (${mime}).`);
    }
  }

  const uniqueId = crypto.randomBytes(6).toString('hex');
  const storagePath = `${folder}/${Date.now()}_${uniqueId}.${detected.ext}`;

  const { data, error } = await supabaseAdmin.storage
    .from('media')
    .upload(storagePath, buffer, {
      upsert: false,
      contentType: detected.mime,
      cacheControl: '31536000',
    });

  if (error) {
    throw new Error(error.message || 'Storage upload failed.');
  }

  const { data: urlData } = supabaseAdmin.storage.from('media').getPublicUrl(data.path);
  const publicUrl = urlData?.publicUrl || '';
  if (!/^https:\/\//i.test(publicUrl)) {
    throw new Error('Generated public URL must use HTTPS.');
  }

  return {
    fileName: rawName.slice(0, 140),
    path: data.path,
    publicUrl,
    url: publicUrl,
    mimeType: detected.mime,
    size: buffer.length,
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const auth = await requireAdmin(req, res);
  if (!auth) return;

  try {
    const body = req.body || {};
    const rawFolder = typeof body.folder === 'string' ? body.folder.trim().toLowerCase() : 'products';
    const safeFolder = ALLOWED_FOLDERS.has(rawFolder) ? rawFolder : 'products';

    // Support batch array if small enough, or standard single-file payload
    if (Array.isArray(body.files)) {
      if (body.files.length === 0 || body.files.length > 10) {
        return res.status(400).json({ error: 'Provide between 1 and 10 image files per batch.' });
      }
      const results = [];
      const errors = [];
      for (let i = 0; i < body.files.length; i++) {
        const item = body.files[i] || {};
        try {
          const uploaded = await processAndUploadOne({
            dataBase64: item.dataBase64,
            contentType: item.contentType,
            fileName: item.fileName,
            folder: safeFolder,
          });
          results.push(uploaded);
        } catch (fileErr) {
          errors.push({
            index: i,
            fileName: item.fileName || `image_${i + 1}`,
            error: fileErr.message || 'Upload failed',
          });
        }
      }

      if (results.length === 0) {
        return res.status(400).json({
          success: false,
          error: errors[0]?.error || 'No images could be uploaded.',
          errors,
        });
      }

      return res.status(201).json({
        success: true,
        urls: results.map((r) => r.publicUrl),
        results,
        errors,
      });
    }

    const uploaded = await processAndUploadOne({
      dataBase64: body.dataBase64,
      contentType: body.contentType,
      fileName: body.fileName,
      folder: safeFolder,
    });

    return res.status(201).json({
      success: true,
      ...uploaded,
    });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Product image upload failed.' });
  }
}
