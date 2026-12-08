// ============================================
// POST /api/enquiries/upload-reference
// Secure server-side upload of customer customization reference images
// to Supabase Storage `media/enquiries/...` using service_role.
// Validates file extension, MIME type, magic bytes, and size (max 5 MB).
// ============================================
import { supabaseAdmin, getAuthenticatedUser } from '../../../lib/supabaseAdmin';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '8mb',
    },
  },
};

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['image/gif', 'gif'],
]);

function detectImageSignature(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'png';
  // GIF: GIF87a / GIF89a
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) return 'gif';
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
    return 'webp';
  }
  return null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const user = await getAuthenticatedUser(req);
    const { dataBase64, contentType, fileName } = req.body || {};

    if (!dataBase64 || typeof dataBase64 !== 'string') {
      return res.status(400).json({ error: 'Image file payload is required.' });
    }

    const stripped = dataBase64.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '').trim();
    const buffer = Buffer.from(stripped, 'base64');

    if (!buffer.length || buffer.length > MAX_FILE_BYTES) {
      return res.status(400).json({ error: 'Reference image must be between 1 byte and 5 MB.' });
    }

    const detectedExt = detectImageSignature(buffer);
    if (!detectedExt) {
      return res.status(400).json({ error: 'Unsupported or corrupted image format. Please upload JPG, PNG, WebP, or GIF.' });
    }

    const mime = typeof contentType === 'string' ? contentType.toLowerCase().trim() : '';
    const resolvedExt = ALLOWED_TYPES.get(mime) || detectedExt;
    const safePrefix = user?.id ? user.id.slice(0, 8) : 'guest';
    const randomPart = Math.random().toString(36).slice(2, 8);
    const storagePath = `enquiries/${safePrefix}_${Date.now()}_${randomPart}.${resolvedExt}`;

    const { data, error } = await supabaseAdmin.storage
      .from('media')
      .upload(storagePath, buffer, {
        upsert: false,
        contentType: mime && ALLOWED_TYPES.has(mime) ? mime : `image/${detectedExt === 'jpg' ? 'jpeg' : detectedExt}`,
      });

    if (error) {
      return res.status(500).json({ error: error.message || 'Unable to store reference image.' });
    }

    const { data: urlData } = supabaseAdmin.storage.from('media').getPublicUrl(data.path);

    return res.status(201).json({
      success: true,
      fileName: typeof fileName === 'string' ? fileName.slice(0, 120) : `reference.${resolvedExt}`,
      path: data.path,
      publicUrl: urlData.publicUrl,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to upload reference image.' });
  }
}
