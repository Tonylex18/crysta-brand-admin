import type { Plugin } from 'vite';

// Security headers for the admin panel. One source of truth: served by `vite preview` and written to
// dist/_headers on build (Netlify / Cloudflare Pages format). Copy the same values into any other host.
//
// Allowed third parties, and why:
// - Our API (VITE_BACKEND_URL): data, auth and product images.
// - Cloudflare Turnstile: captcha on OTP resend.
// - Cloudinary: product and category images.
// - Google Maps (Places search on the pickup stations page), only when VITE_GOOGLE_MAPS_API_KEY is
//   set: the domains Google lists for the Maps JavaScript API, https only, without 'unsafe-inline'
//   or 'unsafe-eval'.
// The admin takes no payments, so Paystack is not allowed here.
const TURNSTILE = 'https://challenges.cloudflare.com';
const CLOUDINARY_IMAGES = 'https://res.cloudinary.com';
const GOOGLE_MAPS = {
  script: ['https://*.googleapis.com', 'https://*.gstatic.com', 'https://*.google.com'],
  img: ['https://*.googleapis.com', 'https://*.gstatic.com', 'https://*.google.com', 'https://*.googleusercontent.com'],
  connect: ['https://*.googleapis.com', 'https://*.google.com', 'https://*.gstatic.com'],
  font: ['https://fonts.gstatic.com'],
  style: ['https://fonts.googleapis.com'],
  frame: ['https://*.google.com'],
};

type Env = Record<string, string | undefined>;

// scheme://host[:port] of a URL, or undefined. (No URL global here: this runs under the node tsconfig.)
const toOrigin = (value?: string) => value?.trim().match(/^(https?:\/\/[^/?#\s]+)/i)?.[1]?.toLowerCase();

const list = (value?: string) =>
  (value || '')
    .split(',')
    .map((entry) => toOrigin(entry.trim()))
    .filter((entry): entry is string => Boolean(entry));

export const buildSecurityHeaders = (env: Env): Record<string, string> => {
  const api = toOrigin(env.VITE_BACKEND_URL);
  // Extra image hosts, e.g. if images are ever served from a CDN or another API hostname.
  const extraImages = list(env.VITE_CSP_IMG_ORIGINS);
  const unique = (values: (string | undefined)[]) => Array.from(new Set(values.filter(Boolean)));
  const maps = env.VITE_GOOGLE_MAPS_API_KEY?.trim() ? GOOGLE_MAPS : null;

  const directives: Record<string, (string | undefined)[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", TURNSTILE, ...(maps?.script ?? [])],
    // Inline styles only (React style attributes, toast styles). No inline scripts.
    'style-src': ["'self'", "'unsafe-inline'", ...(maps?.style ?? [])],
    'img-src': ["'self'", 'data:', 'blob:', api, CLOUDINARY_IMAGES, ...extraImages, ...(maps?.img ?? [])],
    'font-src': ["'self'", 'data:', ...(maps?.font ?? [])],
    'connect-src': ["'self'", api, ...(maps?.connect ?? [])],
    'frame-src': [TURNSTILE, ...(maps?.frame ?? [])],
    ...(maps ? { 'worker-src': ["'self'", 'blob:'] } : {}),
    'frame-ancestors': ["'none'"],
    'form-action': ["'self'"],
    'base-uri': ["'self'"],
    'object-src': ["'none'"],
  };

  const csp = Object.entries(directives)
    .map(([name, values]) => `${name} ${unique(values).join(' ')}`)
    .join('; ');

  return {
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    // For browsers that predate frame-ancestors.
    'X-Frame-Options': 'DENY',
  };
};

/**
 * Serves the headers from `vite preview` and writes dist/_headers. Not applied to `vite dev`:
 * its hot-reload runtime needs inline scripts, which the policy forbids.
 */
export const securityHeaders = (env: Env): Plugin => {
  const headers = buildSecurityHeaders(env);
  return {
    name: 'crysta-admin-security-headers',
    configurePreviewServer(server) {
      server.middlewares.use((_req, res, next) => {
        for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
        next();
      });
    },
    generateBundle() {
      const lines = Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`);
      this.emitFile({ type: 'asset', fileName: '_headers', source: ['/*', ...lines, ''].join('\n') });
    },
  };
};
