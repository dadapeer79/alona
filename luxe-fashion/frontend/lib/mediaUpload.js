// ============================================
// SAFE ADMIN MEDIA UPLOAD & IMAGE SANITIZATION HELPERS
// Routes product/wholesale/customization images through the authenticated
// /api/upload/products endpoint (server-side magic-byte validation + Storage upload)
// and validates non-product admin assets before bucket upload.
// ============================================
import { supabase } from './supabase';

const PRODUCT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const PRODUCT_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

const GENERAL_MIME_TYPES = new Set([
  ...PRODUCT_MIME_TYPES,
  'image/avif',
  'image/gif',
]);

const GENERAL_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif']);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export function dedupeAndSanitizeImageUrls(inputList = []) {
  if (!Array.isArray(inputList)) return [];
  const seen = new Set();
  const clean = [];
  for (const entry of inputList) {
    const raw =
      typeof entry === 'string'
        ? entry
        : entry && typeof entry === 'object'
          ? entry.url || entry.publicUrl || ''
          : '';
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    // Reject temporary local blob URLs, inline data URIs, or insecure schemes
    if (/^(blob:|data:|javascript:|http:\/\/)/i.test(trimmed)) continue;
    if (!/^https:\/\//i.test(trimmed)) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    clean.push(trimmed);
  }
  return clean;
}

export function validateProductImageFile(file) {
  if (!file) {
    return { valid: false, error: 'No file selected.' };
  }

  const ext = String(file.name || '').split('.').pop()?.toLowerCase() || '';
  const mime = String(file.type || '').toLowerCase();

  if (!PRODUCT_EXTENSIONS.has(ext) || (mime && !PRODUCT_MIME_TYPES.has(mime))) {
    return {
      valid: false,
      error: `${file.name || 'File'}: Only JPG, JPEG, PNG, and WebP images are allowed.`,
    };
  }

  if (!Number(file.size) || Number(file.size) > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      error: `${file.name || 'File'}: Image size must be between 1 byte and 10 MB.`,
    };
  }

  return { valid: true, ext };
}

export function validateAdminImageFile(file) {
  if (!file) {
    return { valid: false, error: 'No file selected.' };
  }

  const ext = String(file.name || '').split('.').pop()?.toLowerCase() || '';
  const mime = String(file.type || '').toLowerCase();

  if (!GENERAL_EXTENSIONS.has(ext) || (mime && !GENERAL_MIME_TYPES.has(mime))) {
    return {
      valid: false,
      error: 'Only JPG, PNG, WebP, AVIF, and GIF image files are allowed.',
    };
  }

  if (Number(file.size || 0) > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      error: 'Image size must be 10 MB or smaller.',
    };
  }

  return { valid: true, ext };
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Unable to read ${file?.name || 'image file'}.`));
    reader.readAsDataURL(file);
  });
}

async function getAdminAccessToken() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('Admin authentication required for media upload.');
  }
  return session.access_token;
}

export async function uploadProductImageViaApi(file, folder = 'products') {
  const check = validateProductImageFile(file);
  if (!check.valid) {
    throw new Error(check.error);
  }

  const token = await getAdminAccessToken();
  const dataBase64 = await readFileAsBase64(file);

  const response = await fetch('/api/upload/products', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      dataBase64,
      contentType: file.type || undefined,
      fileName: file.name || `product.${check.ext}`,
      folder,
    }),
  });

  if (response.status === 413) {
    throw new Error(`${file.name}: Image is too large for serverless upload (~3.3 MB max on hosted edge). Please compress and retry.`);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.publicUrl) {
    throw new Error(data?.error || `Failed to upload ${file.name || 'image'}.`);
  }

  return {
    path: data.path,
    publicUrl: data.publicUrl,
    url: data.publicUrl,
    fileName: data.fileName || file.name,
  };
}

export async function uploadProductImagesBatch(files = [], { folder = 'products', onProgress } = {}) {
  const list = Array.from(files || []).filter(Boolean);
  const uploadedUrls = [];
  const errors = [];

  for (let i = 0; i < list.length; i++) {
    const file = list[i];
    onProgress?.({
      current: i + 1,
      total: list.length,
      fileName: file.name,
      succeeded: uploadedUrls.length,
      failed: errors.length,
    });

    try {
      const res = await uploadProductImageViaApi(file, folder);
      uploadedUrls.push(res.publicUrl);
    } catch (err) {
      errors.push({
        fileName: file.name || `Image ${i + 1}`,
        error: err.message || 'Upload failed',
        file,
      });
    }
  }

  return {
    uploadedUrls: dedupeAndSanitizeImageUrls(uploadedUrls),
    errors,
  };
}

export async function uploadAdminMediaFile(file, folder = 'general') {
  const safeFolder = String(folder || 'general').replace(/[^a-z0-9/_-]/gi, '') || 'general';
  if (['products', 'wholesale', 'customization'].includes(safeFolder)) {
    const uploaded = await uploadProductImageViaApi(file, safeFolder);
    return {
      path: uploaded.path,
      publicUrl: uploaded.publicUrl,
    };
  }

  const check = validateAdminImageFile(file);
  if (!check.valid) {
    throw new Error(check.error);
  }

  await getAdminAccessToken();
  const filename = `${safeFolder}/${Date.now()}_${Math.random().toString(36).slice(2, 10)}.${check.ext}`;

  const { data, error } = await supabase.storage.from('media').upload(filename, file, {
    upsert: false,
    contentType: file.type || undefined,
  });

  if (error) {
    throw new Error(error.message || 'Image upload failed.');
  }

  const { data: urlData } = supabase.storage.from('media').getPublicUrl(data.path);
  return {
    path: data.path,
    publicUrl: urlData.publicUrl,
  };
}
