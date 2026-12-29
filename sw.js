/*
  Brain Trainer - service worker (offline support).

  What it does, in plain words:
  - Keeps a copy of the APP FILES (pages, styles, scripts, fonts, icons) so the
    app opens without internet after the first successful visit.
  - Each version uses its own copy, named with the version number.
    When a new version is published, the new copy is prepared in the background,
    then the app shows "Brain Trainer has been updated" with a Refresh button.
  - Old copies of APP FILES are removed only after the new version takes over.

  What it NEVER touches:
  - Player progress. Progress lives in the browser's local storage, which this
    file cannot read, change or delete.

  Works from any folder (for example a GitHub Pages project address), because
  every path below is relative to this file.
*/
const VERSION = "0.6.0";
const CACHE_PREFIX = "brain-trainer-app-";
const CACHE_NAME = CACHE_PREFIX + VERSION;

/* Every file the app needs. Kept in sync with the release (checked before packaging). */
const APP_FILES = [
  "./",
  "index.html",
  "manifest.json",
  "styles/main.css",
  "styles/components.css",
  "styles/games.css",
  "js/utilities.js",
  "js/storage.js",
  "js/game-kit.js",
  "js/coach.js",
  "js/app.js",
  "games/number-recall.js",
  "games/maths-run.js",
  "games/quick-maths.js",
  "games/full-table.js",
  "games/times-tables.js",
  "assets/fonts/archivo.woff2",
  "assets/fonts/inter.woff2",
  "assets/fonts/plexmono-500.woff2",
  "assets/fonts/plexmono-700.woff2",
  "assets/icons/favicon.svg",
  "assets/icons/favicon-32.png",
  "assets/icons/apple-touch-icon.png",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "assets/icons/icon-maskable-512.png"
];

/* Install: download a fresh copy of every app file (bypassing the browser cache). */
self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(APP_FILES.map(function (url) {
        return fetch(new Request(url, { cache: "reload" })).then(function (res) {
          if (!res.ok) throw new Error("Could not download " + url);
          return cache.put(url, res);
        });
      }));
    })
  );
  // No automatic takeover: the app asks the player to tap Refresh,
  // so a game in progress is never interrupted.
});

/* Activate: remove only OLD Brain Trainer app-file copies. Never player data. */
self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.map(function (n) {
        if (n.indexOf(CACHE_PREFIX) === 0 && n !== CACHE_NAME) return caches.delete(n);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* The app's Refresh button sends this message to switch to the new version. */
self.addEventListener("message", function (event) {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

/*
  Fetch:
  - Opening the app (page navigation): use the saved copy straight away, so the
    app opens instantly and works offline. Updates arrive through the update check.
  - Other app files: saved copy first, internet only if missing.
  - Anything from another website: not handled (Brain Trainer uses none).
*/
self.addEventListener("fetch", function (event) {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      caches.open(CACHE_NAME).then(function (cache) {
        return cache.match("index.html").then(function (hit) { return hit || fetch(req); });
      }).catch(function () { return fetch(req); })
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.match(req, { ignoreSearch: true }).then(function (hit) { return hit || fetch(req); });
    })
  );
});
