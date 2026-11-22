export const getApiBaseUrl = () => {
  const configuredUrl = process.env.NEXT_PUBLIC_API_URL;

  if (configuredUrl) {
    // If it's a relative path like /api, return as-is (Next.js API routes)
    if (configuredUrl.startsWith('/')) return configuredUrl.replace(/\/$/, '');
    return configuredUrl.replace(/\/$/, '');
  }

  // Default: use Next.js API routes (same origin)
  return '/api';
};