import type { NextConfig } from "next";
import { withPayload } from "@payloadcms/next/withPayload";
import { cloudfront_domain } from "./app/data/consts";

// A fork points S3_PUBLIC_BASE_URL at its own CDN; allow that host so next/image does not 500.
// Both are listed so CARE's CloudFront and a fork's host work without editing this file.
const mediaHostnames = Array.from(
  new Set(
    [
      process.env.S3_PUBLIC_BASE_URL ? new URL(process.env.S3_PUBLIC_BASE_URL).hostname : null,
      cloudfront_domain,
    ].filter((h): h is string => Boolean(h)),
  ),
);

// Admin uploads PUT straight to the S3 bucket (clientUploads), so connect-src needs its hosts.
const s3UploadOrigins =
  process.env.S3_BUCKET && process.env.S3_REGION
    ? [
        `https://${process.env.S3_BUCKET}.s3.${process.env.S3_REGION}.amazonaws.com`,
        `https://${process.env.S3_BUCKET}.s3.amazonaws.com`,
      ]
    : [];
const mediaOrigins = mediaHostnames.map((h) => `https://${h}`);
const ahrefs = 'https://analytics.ahrefs.com';
// Next's dev server (HMR, React debugging) needs eval; production builds do not.
const isDev = process.env.NODE_ENV !== 'production';

// Pages are statically cached, so a per-request nonce is not an option; inline scripts stay allowed.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''} ${ahrefs}`,
  "style-src 'self' 'unsafe-inline'",
  // Payload admin shows each signed-in user's Gravatar.
  `img-src 'self' data: blob: ${mediaOrigins.join(' ')} https://www.gravatar.com`,
  "font-src 'self' data:",
  `connect-src 'self' ${ahrefs} ${[...mediaOrigins, ...s3UploadOrigins].join(' ')}`,
  `media-src 'self' blob: ${mediaOrigins.join(' ')}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const permissionsPolicy = [
  'camera=()',
  'microphone=()',
  'geolocation=()',
  'payment=()',
  'usb=()',
  'serial=()',
  'bluetooth=()',
  'browsing-topics=()',
].join(', ');

const nextConfig: NextConfig = {
  images: {
    minimumCacheTTL: 2678400, // 31 days
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      { protocol: 'https', hostname: 'placehold.co' },
      ...mediaHostnames.map((hostname) => ({ protocol: 'https' as const, hostname })),
    ],
  },
  async redirects() {
    // One host for search engines; canonical tags already say apex, this makes it a hard 308.
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.careproject.cy' }],
        destination: 'https://careproject.cy/:path*',
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // Stops /admin being framed, so a volunteer cannot be clickjacked into destructive actions.
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'Permissions-Policy', value: permissionsPolicy },
        ],
      },
      {
        // robots.txt stops crawling but not indexing of linked admin/API URLs.
        source: '/:dir(admin|api)/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
    ];
  },
};

export default withPayload(nextConfig);
