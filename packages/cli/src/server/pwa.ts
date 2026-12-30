/**
 * Static-asset service worker + icons (v0.11.0 T4).
 *
 * The worker deliberately handles ONLY static vendor assets and icons. It
 * never caches navigation HTML, `/api/*`, `/ws` or any authenticated content,
 * and there is intentionally NO web-app manifest / install prompt for now: an
 * installed PWA would still need the local Mugil server running, so users get
 * the Bun-compiled single binaries from the official GitHub releases page.
 */
import { FAVICON_ICO_BASE64, PWA_ICONS } from './pwaAssets.js';

/** Static assets safe to precache (no auth, no secrets, version-busted by cache name). */
const PRECACHE_PATHS = [
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/vendor/xterm/xterm.css',
  '/vendor/xterm/xterm.js',
  '/vendor/xterm/addon-fit.js',
  '/vendor/xterm/addon-web-links.js',
  '/vendor/web/marked.min.js',
  '/vendor/web/katex.min.js',
  '/vendor/web/katex.min.css',
  '/vendor/web/modernView.js',
];

export function getServiceWorkerJs(version: string): string {
  const cacheName = `mugil-static-${version.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  return [
    `// Mugil static-asset service worker (generated). Cache: ${cacheName}`,
    `const CACHE = ${JSON.stringify(cacheName)};`,
    `const PRECACHE = ${JSON.stringify(PRECACHE_PATHS)};`,
    "const CACHE_PREFIX = 'mugil-static-';",
    '',
    "self.addEventListener('install', (event) => {",
    '  event.waitUntil(',
    '    caches.open(CACHE)',
    '      .then((cache) => Promise.all(PRECACHE.map((url) => cache.add(url).catch(() => null))))',
    '      .then(() => self.skipWaiting())',
    '  );',
    '});',
    '',
    "self.addEventListener('activate', (event) => {",
    '  event.waitUntil(',
    '    caches.keys()',
    '      .then((keys) => Promise.all(',
    "        keys.filter((k) => k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE).map((k) => caches.delete(k))",
    '      ))',
    '      .then(() => self.clients.claim())',
    '  );',
    '});',
    '',
    "self.addEventListener('fetch', (event) => {",
    '  const req = event.request;',
    "  if (req.method !== 'GET') return;",
    '  const url = new URL(req.url);',
    '  if (url.origin !== self.location.origin) return;',
    "  if (url.pathname.indexOf('/api/') === 0 || url.pathname === '/ws') return;",
    '  const isStatic =',
    "    url.pathname.indexOf('/vendor/') === 0 || url.pathname.indexOf('/icons/') === 0;",
    '  // Navigations and app shell HTML stay network-first and are never cached.',
    '  if (!isStatic) return;',
    '  event.respondWith(',
    '    caches.open(CACHE).then((cache) =>',
    '      cache.match(req, { ignoreSearch: true }).then((cached) => {',
    '        const network = fetch(req)',
    '          .then((res) => {',
    '            if (res && res.ok) {',
    '              cache.put(req, res.clone()).catch(() => null);',
    '            }',
    '            return res;',
    '          })',
    '          .catch(() => cached || Response.error());',
    '        return cached || network;',
    '      })',
    '    )',
    '  );',
    '});',
    '',
  ].join('\n');
}

export function getPwaIconBuffer(key: keyof typeof PWA_ICONS): Buffer {
  return Buffer.from(PWA_ICONS[key], 'base64');
}

export function getFaviconIcoBuffer(): Buffer {
  return Buffer.from(FAVICON_ICO_BASE64, 'base64');
}
