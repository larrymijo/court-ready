// Turns the output of `npx expo export --platform web` into an installable, offline-capable web
// app for GitHub Pages:
//   1. index.html gets the tags iOS/Android need for "Add to Home Screen" (full screen, icon,
//      status bar, notch-safe viewport), and what an iPhone's home-screen app needs to fill the screen.
//   2. sw.js precaches the app shell, then downloads exercise photos in the background.
//   3. 404.html is a copy of index.html, so deep links like /<repo>/routine/lower work on Pages.
//   4. The page and sw.js both carry the build's id, so an app left open can tell when a newer
//      build has been cached and offer "New version ready" (src/lib/serviceWorker.web.ts).
//   5. The icon addresses carry a fingerprint of the icon files, so a changed icon is fetched again
//      instead of being shown from the browser's memory.
//
// The beta copy (EXPO_PUBLIC_CHANNEL=beta) is built the same way with its own base path, name and
// cache, so it installs as a second home-screen app next to the main one. The Pages workflow puts
// it in the main build's beta/ folder.
//
// Usage: EXPO_PUBLIC_BASE_URL=/court-ready node scripts/finish-web-build.mjs [dist]
//        EXPO_PUBLIC_BASE_URL=/court-ready/beta EXPO_PUBLIC_CHANNEL=beta node scripts/finish-web-build.mjs [dist]
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const dist = process.argv[2] ?? 'dist';
const base = (process.env.EXPO_PUBLIC_BASE_URL ?? '').replace(/\/+$/, '');
const beta = process.env.EXPO_PUBLIC_CHANNEL === 'beta';
// The beta copy gets its own name, so the two icons on the home screen can be told apart.
const homeScreenName = beta ? 'Hybrid Beta' : 'Hybrid';
// Each copy only cleans up caches it made itself, so the two never delete each other's files.
const cachePrefix = beta ? 'court-ready-beta-' : 'court-ready-app-';

// Browsers remember an icon by its address. The icon files keep their names from build to build, so
// their addresses get a fingerprint of the pictures: a new icon has a new address and is fetched
// again. (After the rename to Hybrid, Safari kept showing the old icon because the address was the same.)
const ICON_FILES = ['favicon.ico', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png'];
const iconHash = createHash('sha256');
for (const file of ICON_FILES) {
  if (existsSync(join(dist, file))) iconHash.update(file).update(readFileSync(join(dist, file)));
}
const iconVersion = iconHash.digest('hex').slice(0, 8);
const versioned = (url) => `${url.split('?')[0]}?v=${iconVersion}`;

function listFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? listFiles(path) : [path];
  });
}

// 1. Home-screen tags.
//
// An iPhone reads the status bar style once, when the icon is added. "black" starts the app below a
// solid status bar. It used to be "black-translucent", which draws the app behind the status bar. Since
// iOS 26.1 that goes wrong twice: iOS blurs the top of the app, and lays the app out one status bar too
// short, which leaves an empty band at the bottom. Icons added before keep that style until they are
// added again, so the rules below work for both:
//   - The app is as tall as the screen says it is: a short layout gets the height of the status bar back.
//     Windows over the app (sheets, questions) are placed by the short layout, so they get it too.
//   - A black strip stays on top. In an old icon it covers the status bar, so nothing runs behind the
//     clock. In a new one it is a thin line, there because iOS doesn't blur a page that has a solid,
//     fixed, full-width box at its top edge.
// The room that screens leave at the top is in src/lib/homeScreen.ts.
const HOME_SCREEN_CSS = `
      #status-strip { display: none; }
      .home-screen #status-strip {
        display: block; position: fixed; top: 0; left: 0; width: 100%; z-index: 10000;
        height: max(12px, env(safe-area-inset-top)); background-color: #000000;
      }
      @supports (height: 100dvh) {
        .home-screen { --app-height: min(max(100vh, 100lvh), calc(100dvh + env(safe-area-inset-top))); }
        .home-screen, .home-screen body { height: var(--app-height); }
        .home-screen body > div:not(#root):not(#status-strip) > div, .home-screen [aria-modal="true"] {
          bottom: auto; height: var(--app-height);
        }
      }`;
const indexPath = join(dist, 'index.html');
let html = readFileSync(indexPath, 'utf8');
const viewport =
  '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" />';
html = /<meta name="viewport"[^>]*>/.test(html)
  ? html.replace(/<meta name="viewport"[^>]*>/, viewport)
  : html.replace('</head>', `${viewport}\n</head>`);
// Stands in for the build id until it is known: the id is worked out from every file, this page included.
const BUILD_PENDING = 'window.__COURT_READY_BUILD__="pending"';
const tags = [
  // Tells the app which copy it is (src/lib/channel.ts), so the beta copy saves under its own key,
  // and which build it is, so it can tell when a newer one is ready.
  `<script>window.__COURT_READY_CHANNEL__=${JSON.stringify(beta ? 'beta' : 'main')};${BUILD_PENDING}</script>`,
  `<link rel="manifest" href="${base}/manifest.json" />`,
  `<link rel="apple-touch-icon" href="${base}/icons/apple-touch-icon.png" />`,
  '<meta name="theme-color" content="#000000" />',
  '<meta name="mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black" />',
  `<meta name="apple-mobile-web-app-title" content="${homeScreenName}" />`,
  '<style>html, body { background-color: #000000; overscroll-behavior: none; }</style>',
  // Before the page is drawn, so nothing jumps. Only Safari on iPhone and iPad knows navigator.standalone.
  "<script>if (navigator.standalone) document.documentElement.classList.add('home-screen')</script>",
  `<style id="home-screen">${HOME_SCREEN_CSS}\n    </style>`,
];
if (!html.includes('rel="manifest"')) {
  html = html.replace('</head>', `\n    ${tags.join('\n    ')}\n  </head>`);
  html = html.replace(/<body[^>]*>/, (body) => `${body}\n    <div id="status-strip" aria-hidden="true"></div>`);
}
// The icon links, the one Expo wrote for the favicon included, point at the fingerprinted addresses.
html = html.replace(
  /(<link rel="(?:icon|shortcut icon|apple-touch-icon)"[^>]*href=")([^"]+)(")/g,
  (_match, start, href, end) => `${start}${versioned(href)}${end}`,
);
// Run on a folder that was finished before, the page already names a build: start from the stand-in again.
html = html.replace(/window\.__COURT_READY_BUILD__="[^"]*"/, BUILD_PENDING);
writeFileSync(indexPath, html);

const manifestPath = join(dist, 'manifest.json');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const icons = (manifest.icons ?? []).map((icon) => ({ ...icon, src: versioned(icon.src) }));
  const named = beta ? { ...manifest, name: 'Hybrid Beta', short_name: homeScreenName, icons } : { ...manifest, icons };
  writeFileSync(manifestPath, `${JSON.stringify(named, null, 2)}\n`);
}

// 2. The build id: a fingerprint of everything exported. Any change to any file gives a new one.
const files = listFiles(dist)
  .map((file) => relative(dist, file).split(sep).join('/'))
  .filter((file) => !['sw.js', '404.html'].includes(file) && !file.endsWith('.map') && !file.startsWith('.'))
  .sort();
const hash = createHash('sha256');
// Keep already downloaded photos across updates that change only the app shell.
const mediaHash = createHash('sha256');
const mediaPairs = new Map();
for (const file of files) {
  const content = readFileSync(join(dist, file));
  hash.update(file).update(content);
  const frame = /^media\/([^/]+)\/(start|end)\.webp$/.exec(file);
  if (frame) {
    mediaHash.update(file).update(content);
    mediaPairs.set(frame[1], (mediaPairs.get(frame[1]) ?? 0) + 1);
  }
}
const mediaIds = [];
for (const [id, count] of mediaPairs) {
  if (count === 2) mediaIds.push(id);
  else console.warn(`Skipping incomplete photo pair for ${id}`);
}
const version = hash.digest('hex').slice(0, 12);
const urls = files.filter((file) => !file.startsWith('media/'))
  .map((file) => (file === 'index.html' ? `${base}/` : `${base}/${file}`));
html = html.replace(BUILD_PENDING, `window.__COURT_READY_BUILD__=${JSON.stringify(version)}`);
writeFileSync(indexPath, html);

// 3. 404.html fallback for client-side routes. Pages serves the main build's 404.html for every
// missing path on the site, the beta copy's included. A deep link into the beta copy that reaches
// it is sent to the beta start page, where the beta copy's own service worker takes over.
const betaPath = `${base}/beta/`;
const toBeta = `<script>(function(){var b=${JSON.stringify(betaPath)},p=location.pathname;if(p.indexOf(b)===0&&p!==b)location.replace(b)})()</script>`;
writeFileSync(join(dist, '404.html'), beta ? html : html.replace(/<head[^>]*>/, (head) => `${head}${toBeta}`));

// 4. Service worker with a shell precache and an optional photo download queue.
// Caches this copy made earlier. The main app also owns the names it used before the beta copy existed.
const ownsCache = beta
  ? `(key) => key.startsWith(${JSON.stringify(cachePrefix)})`
  : `(key) => key.startsWith(${JSON.stringify(cachePrefix)}) || /^court-ready-[0-9a-f]{12}$/.test(key)`;
// The beta copy lives under the main app's path but looks after itself.
const skipBeta = beta ? '' : `\n  if (url.pathname.startsWith(${JSON.stringify(betaPath)})) return;`;

const sw = `// Generated by scripts/finish-web-build.mjs. Do not edit.
const VERSION = ${JSON.stringify(version)};
const CACHE = ${JSON.stringify(cachePrefix)} + VERSION;
const MEDIA_CACHE = ${JSON.stringify(`${cachePrefix}media-${mediaHash.digest('hex').slice(0, 12)}`)};
const SHELL = ${JSON.stringify(`${base}/`)};
const PRECACHE = ${JSON.stringify(urls, null, 2)};
const MEDIA = new Map(${JSON.stringify(mediaIds)}.map((id) => [id, ['start', 'end'].map((frame) => SHELL + 'media/' + id + '/' + frame + '.webp')]));
const frames = new Set([...MEDIA.values()].flat());
const ownsCache = ${ownsCache};

// Files with a fingerprint in their name never change, so the browser's own copy will do. The page,
// the manifest and the icons keep their names from build to build: fetch those afresh, or a copy
// the browser still holds from the previous build could end up in this build's cache.
const fresh = (url) => (url.includes('/_expo/') || url.includes('/assets/') ? url : new Request(url, { cache: 'reload' }));

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map(fresh)))
      .then(() => self.skipWaiting()),
  );
});

// The app sends its plan order after hydration. A plan switch can reorder the remaining downloads.
// Only addresses from this build can enter the cache. Interrupted downloads resume on the next visit
// or when the app comes back online.
let pendingFrames = new Set();
let download;
async function fillMediaCache() {
  const cache = await caches.open(MEDIA_CACHE);
  while (pendingFrames.size) {
    const url = pendingFrames.values().next().value;
    pendingFrames.delete(url);
    if (await cache.match(url)) continue;
    let response;
    try {
      response = await fetch(fresh(url));
    } catch {
      if (!self.navigator.onLine) return;
      continue;
    }
    if (await isPhoto(response)) await cache.put(url, response);
  }
}

async function isPhoto(response) {
  if (!response.ok) return false;
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (type === 'image/webp') return true;
  if (type && type !== 'application/octet-stream') return false;
  // Some static hosts serve WebP with a generic MIME type. Check its container signature so
  // a fallback HTML page or an interrupted download doesn't replace a usable photo.
  try {
    const bytes = new Uint8Array(await response.clone().arrayBuffer());
    return String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF'
      && String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP';
  } catch {
    return false;
  }
}

function queueMedia(exerciseIds) {
  const preferred = exerciseIds.flatMap((id) => MEDIA.get(id) || []);
  pendingFrames = new Set([...preferred, ...frames]);
  if (!download) {
    download = fillMediaCache().catch(() => {}).finally(() => { download = undefined; });
  }
  return download;
}

// The open app asks which build is cached here. If it is not the one on screen, the app offers
// "New version ready" (src/lib/serviceWorker.web.ts).
self.addEventListener('message', (event) => {
  const port = event.ports && event.ports[0];
  if (port && event.data && event.data.type === 'court-ready:version') port.postMessage({ version: VERSION });
  if (event.data?.type === 'court-ready:cache-media' && Array.isArray(event.data.exerciseIds)) {
    event.waitUntil(queueMedia(event.data.exerciseIds));
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => ownsCache(key) && key !== CACHE && key !== MEDIA_CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

// A response that followed a redirect can't answer a page load, so hand back a plain copy of it.
function plain(response) {
  if (!response.redirected) return response;
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: response.headers });
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(SHELL)) return;${skipBeta}
  if (request.mode === 'navigate' && !/\\.[a-z0-9]+$/i.test(url.pathname)) {
    // Every page of the app is the same shell. Ask the network for it first so a new version shows
    // up; offline, or when the host answers with an error page, use the cached copy.
    const cached = () => caches.match(SHELL, { cacheName: CACHE }).catch(() => undefined);
    event.respondWith(
      fetch(SHELL, { cache: 'no-store' })
        .then((response) => (response.ok ? plain(response) : cached().then((hit) => hit || response)))
        .catch(async () => (await cached()) || new Response('Go online and reopen Hybrid to restore its offline copy.', {
          status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        })),
    );
    return;
  }
  if (frames.has(url.pathname)) {
    event.respondWith((async () => {
      const cached = await caches.match(url.pathname, { cacheName: MEDIA_CACHE }).catch(() => undefined);
      if (cached) return cached;
      const response = await fetch(fresh(url.pathname));
      if (await isPhoto(response)) {
        // A full or unavailable cache must still let someone view the photo online.
        try { await (await caches.open(MEDIA_CACHE)).put(url.pathname, response.clone()); } catch {}
      }
      return response;
    })());
    return;
  }
  event.respondWith(caches.match(request, { cacheName: CACHE }).then((hit) => hit || fetch(request)));
});
`;
writeFileSync(join(dist, 'sw.js'), sw);

console.log(
  `Web build ready (${beta ? 'beta' : 'main'} copy): base "${base || '/'}", ${urls.length} files precached, ${mediaIds.length} background photo pairs, version ${version}.`,
);
