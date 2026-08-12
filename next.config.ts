import type { NextConfig } from 'next';

/**
 * The API is reached through this app, never directly from the browser.
 *
 * That is the whole reason the refresh cookie can be `SameSite=Strict`: browser and API are the
 * same site because every `/api/*` call is proxied here. Point the browser at the API's own
 * origin instead and the cookie stops travelling, so the session silently dies on reload.
 *
 * See ARQUITECTURA.md §1.1 — this also means the hosting must serve both behind one domain.
 */
const apiOrigin = process.env.API_ORIGIN ?? 'http://localhost:5080';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  {
    // The access token lives in a JavaScript variable, so an injected script is the one thing
    // that can reach it. This is the wall in front of that.
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      // 'unsafe-eval' sólo en desarrollo: Fast Refresh evalúa cadenas y sin esto no recarga.
      // En producción no se concede — el token de acceso vive en una variable de JavaScript.
      process.env.NODE_ENV === 'development'
        ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
        : "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "connect-src 'self'",
      "font-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
  },
];

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiOrigin}/api/:path*` }];
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
