import type { NextConfig } from 'next';

/**
 * The API is reached through this app, never directly from the browser: `app/api/[...ruta]`
 * proxies every call at request time.
 *
 * El proxy NO vive aquí. Un `rewrite` se resuelve al compilar y congela la dirección de la API en
 * la imagen; leerla en cada petición es lo que permite que la misma imagen sirva en cualquier
 * entorno y que la dirección sea una variable de verdad.
 *
 * That is the whole reason the refresh cookie can be `SameSite=Strict`: browser and API are the
 * same site because every `/api/*` call is proxied here. Point the browser at the API's own
 * origin instead and the cookie stops travelling, so the session silently dies on reload.
 *
 * See ARQUITECTURA.md §1.1 — this also means the hosting must serve both behind one domain.
 */

// Sin esto la aplicación arranca en producción apuntando a localhost y todas las llamadas fallan
// en silencio. Falla cerrada, pero tarde: mejor que no arranque.
//
// Sólo al servir, no al compilar: el build no habla con la API, y exigirlo ahí obligaría a
// inventar un valor en la máquina de integración sólo para que compile.
// La comprobación de que API_ORIGIN existe vive en instrumentation.ts: esto se evalúa también al
// compilar, y el build no habla con la API.

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Este es el único punto donde se emiten cabeceras al navegador: la API vive detrás del
  // rewrite, así que su HSTS no protege a nadie. Dos años y preload, como pide CLAUDE.md.
  ...(process.env.NODE_ENV === 'production'
    ? [
        {
          key: 'Strict-Transport-Security',
          value: 'max-age=63072000; includeSubDomains; preload',
        },
      ]
    : []),
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  {
    // Defensa en profundidad, no una garantía: `'unsafe-inline'` sigue ahí porque Next inyecta
    // los scripts del payload RSC en línea. Quitarlo exige nonces, y los nonces obligan a render
    // dinámico en toda página que los use — hoy 10 de 15 rutas se prerenderizan estáticamente.
    // Decisión consciente: se documenta como deuda en vez de afirmar una protección que no hay.
    // El token en memoria protege contra exfiltración por XSS persistente y por extensiones que
    // leen almacenamiento, no contra ejecución de script arbitrario en la página.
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
      'upgrade-insecure-requests',
    ].join('; '),
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Contenedor: la imagen sólo copia el servidor y sus dependencias reales, no node_modules
  // entero. Azure exige contenedor de todos modos por Chromium (ver ARQUITECTURA §12).
  output: 'standalone',
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      {
        // El enlace de recuperación lleva el token en la query string, así que esta URL completa
        // es una credencial de un solo uso. `strict-origin-when-cross-origin` la manda entera en
        // el `Referer` de cualquier petición del mismo origen: hoy no hay subrecursos externos
        // que la reciban, pero basta una fuente o un pixel de analítica en el futuro para que se
        // filtre. `no-referrer` cierra esa puerta antes de que se abra, y es lo que OWASP pide
        // literalmente para la página de restablecimiento.
        //
        // Va después de la regla general a propósito: en Next gana la última coincidencia.
        source: '/restablecer',
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      },
    ];
  },
};

export default nextConfig;
