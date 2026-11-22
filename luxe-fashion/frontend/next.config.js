/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,

  // Allow images from external domains
  images: {
    domains: [
      'res.cloudinary.com',
      'lh3.googleusercontent.com',  // Google profile images
      'images.unsplash.com',
      'nbwzzwpkusthdhogogqi.supabase.co', // Supabase Storage
    ],
    formats: ['image/avif', 'image/webp'],
  },

  // Headers for security
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
        ],
      },
    ];
  },

  // Transpile Three.js packages
  transpilePackages: ['three'],
};

module.exports = nextConfig;
