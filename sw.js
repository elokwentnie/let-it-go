// Let It Go: service worker (offline support)
// =============================================
//
// What this file does, in plain words:
//   * It keeps a copy of this website's own files (the page, styles, scripts and icons)
//     on your device, so the site still opens when you have no internet.
//   * When you ARE online, it always asks the server for the newest version first and
//     only uses the saved copy if that fails ("network first").
//
// What this file does NOT do:
//   * It never sends anything anywhere. The only requests it makes are plain downloads
//     (GET) of this same website's files, exactly like the browser would make anyway.
//   * It never reads, saves or sees what you type. Your words never become a request,
//     so they never pass through here.
//   * It ignores every request to other websites and every request that isn't a plain
//     download (POST, PUT and so on). Those go straight to the browser, untouched.
//
// The only thing it stores is a copy of the site's own public files, in the browser's
// Cache Storage, under the name below.

// Change the version number when the list of files below changes, so old copies get cleared.
const CACHE = 'letitgo-v4';

// The site's own files, saved on first visit so the site works offline.
const PRECACHE = [
  '/',
  '/index.html',
  '/privacy',
  '/css/base.css',
  '/css/retro.css',
  '/css/modern.css',
  '/css/page.css',
  '/js/era-init.js',
  '/js/era.js',
  '/js/main.js',
  '/js/sound.js',
  '/js/text-layout.js',
  '/js/install.js',
  '/js/icons.js',
  '/js/retro.js',
  '/js/retro-burn.js',
  '/js/modern.js',
  '/js/modern-burn.js',
  '/manifest.webmanifest',
  '/icons/favicon.svg',
  '/icons/favicon-32.png',
  '/icons/apple-touch-icon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
];

// Some hosts answer "/index.html" with a redirect to "/". Browsers refuse to show a saved
// page that came from a redirect, so we save a clean copy of the final response instead.
async function cleanCopy(response) {
  if (!response.redirected) return response;
  const body = await response.blob();
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

// Install: save each file on its own. If one is missing, skip it and keep going,
// so one missing file never breaks offline support for the rest.
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(PRECACHE.map(async (path) => {
      try {
        const response = await fetch(path, { cache: 'no-cache' });
        if (response.ok) await cache.put(path, await cleanCopy(response));
      } catch (err) {
        // Missing file or no connection: ignore it.
      }
    }));
    await self.skipWaiting(); // use the new version straight away
  })());
});

// Activate: delete copies saved by older versions of this file, then take control of open tabs.
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith('letitgo-') && name !== CACHE)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

// Every request the page makes passes by here first.
self.addEventListener('fetch', (event) => {
  const request = event.request;

  // Not a plain download (for example a form post)? Not our business: let it pass untouched.
  if (request.method !== 'GET') return;

  // Another website (for example the helpline link)? Let it pass untouched.
  if (new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(networkFirst(event, request));
});

// Only the site's own files are ever saved (never random addresses someone typed).
const SAVEABLE = new Set(PRECACHE);

// How long to wait for the internet before using the saved copy (for very slow connections).
const NETWORK_TIMEOUT_MS = 4000;

// Try the internet first; if that fails or takes too long, use the saved copy.
async function networkFirst(event, request) {
  const cache = await caches.open(CACHE);
  const path = new URL(request.url).pathname;
  // The main page is saved under "/", everything else under its own path.
  const key = path === '/index.html' ? '/' : path;

  // 'no-cache': always check with the server for a newer version (cheap when nothing changed).
  const network = fetch(request, { cache: 'no-cache' }).then((response) => {
    // Got a good answer from this site: refresh the saved copy in the background.
    if (response.ok && response.type === 'basic' && SAVEABLE.has(key)) {
      const copy = response.clone();
      event.waitUntil(cleanCopy(copy).then((clean) => cache.put(key, clean)).catch(() => {}));
    }
    return response;
  });
  network.catch(() => {}); // a late failure after the saved copy was used is fine

  // If the internet is very slow, answer from the saved copy instead of waiting forever.
  const slow = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS))
    .then(async () => (await cache.match(key, { ignoreSearch: true })) || network);

  try {
    return await Promise.race([network, slow]);
  } catch (err) {
    // Offline (or the server can't be reached): fall back to the saved copy.
    const saved = await cache.match(request, { ignoreSearch: true });
    if (saved) return saved;
    // Opening a page while offline: show the saved main page.
    if (request.mode === 'navigate') {
      const page = (await cache.match('/index.html')) || (await cache.match('/'));
      if (page) return page;
    }
    return Response.error();
  }
}
