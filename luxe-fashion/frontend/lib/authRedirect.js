export function resolveSafeRedirect(rawRedirect, fallback = '/profile') {
  if (typeof rawRedirect !== 'string') return fallback;
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || /^\/[\\:]/.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}
