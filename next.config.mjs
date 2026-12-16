// Set NEXT_BASE_PATH=/soandethi to serve the app under a subpath (see deploy/).
// Empty by default so `pnpm dev` and `next start` keep working at the site root.
const basePath = process.env.NEXT_BASE_PATH ?? '';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ['vega', 'vega-lite', 'openchemlib', 'beautiful-mermaid', '@playwright/test', 'pdfjs-dist', 'tesseract.js', '@tesseract.js-data/eng','@tesseract.js-data/vie'],
  // The clone ships its own visual design system; no remote image hosts are needed.
  images: { remotePatterns: [] },
  eslint: { ignoreDuringBuilds: true },
  basePath: basePath || undefined,
  assetPrefix: basePath || undefined,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          {
            key: 'Content-Security-Policy',
            value: "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
          ...(process.env.NODE_ENV === 'production'
            ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
            : []),
          {
            key: 'X-Copyright-Notice',
            value:
              'Copyright (c) Proprietary Platform. Unauthorized scraping, cloning, reverse-engineering, or automated reproduction violates Vietnamese IP Law & Terms of Service.',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
