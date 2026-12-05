// ============================================
// PURE WHATSAPP NUMBER VALIDATION & FORMATTING
// Shared safely between browser client and Next.js API routes
// ============================================

export const SETTINGS_ROW_ID = 'global';

/**
 * Validates and normalizes a WhatsApp Business number for wa.me URLs.
 * Accepts digits and optional formatting (+, spaces, hyphens, parentheses),
 * then normalizes to country code + digits only (10-15 digits, cannot start with 0).
 */
export function validateAndNormalizeWhatsAppNumber(raw) {
  if (raw === null || raw === undefined) {
    return { valid: false, number: '', error: 'WhatsApp Business number is required.' };
  }

  const trimmed = String(raw).trim();
  if (!trimmed) {
    return { valid: false, number: '', error: 'WhatsApp Business number is required.' };
  }

  if (!/^[+\d\s\-()]+$/.test(trimmed)) {
    return {
      valid: false,
      number: '',
      error: 'WhatsApp number can only contain digits, +, spaces, hyphens, or parentheses.',
    };
  }

  const digits = trimmed.replace(/\D/g, '');
  if (!/^[1-9]\d{9,14}$/.test(digits)) {
    return {
      valid: false,
      number: '',
      error: 'Enter a valid WhatsApp number with country code (10–15 digits, e.g. 919876543210).',
    };
  }

  return { valid: true, number: digits };
}

/**
 * Formats a WhatsApp wa.me URL using country code + digits only (no + or spaces).
 * Returns null if the number is missing or invalid.
 */
export function buildWhatsAppUrl(rawNumber, encodedText = '') {
  const { valid, number } = validateAndNormalizeWhatsAppNumber(rawNumber);
  if (!valid) return null;
  return encodedText
    ? `https://wa.me/${number}?text=${encodedText}`
    : `https://wa.me/${number}`;
}
