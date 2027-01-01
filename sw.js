/* Track Analyzer service worker — v4.9.2
 *
 * Why this exists: until v4.9.2 the app had NO service worker and NO
 * Cache Storage use at all, so nothing ever cleared the browser HTTP
 * cache / installed-PWA snapshot of index.html. A stale index.html
 * loads its own stale ?v= assets, so the whole old version kept
 * running even after a new one was pushed (v4.8.0 shown while v4.9.1
 * was already on GitHub main; Pages CDN lag made it worse).
 *
 * Rules that keep updates landing AND user data safe:
 * - Cache name is versioned: track-analyzer-shell-v<version>. Bump
 *   SW_VERSION on every release, together with js/update.js VERSION
 *   and the ?v= asset stamps in index.html.
 * - Activate deletes ONLY caches named track-analyzer-shell-* that are
 *   not the current one. Other caches on this origin are untouched
 *   (goldkid1000.github.io is shared with other apps).
 * - User data is NEVER in Cache Storage: workouts, plan progress,
 *   settings and clip metadata live in localStorage, block-start
 *   clips in IndexedDB ('track-analyzer' / 'blockstarts'). This worker
 *   never reads, writes or deletes localStorage/IndexedDB, so an
 *   update cannot lose them.
 * - Navigations are network-first with cache:'no-store', so a fresh
 *   index.html always wins when online; the cached shell is only an
 *   offline fallback. version.json / changelog.json / sw.js are never
 *   cached or intercepted.
 * - ?v=<version> assets are cache-first on their exact versioned URL
 *   (a new version means a new URL, so they cannot go stale); a cache
 *   miss fetches with cache:'no-store' so a stale HTTP copy is never
 *   stored under the new URL.
 * - skipWaiting + clients.claim: a new worker takes over immediately;
 *   the page shows a controlled "Update ready" prompt instead of
 *   force-reloading mid-clip (see js/update.js).
 */
'use strict';
var SW_VERSION = '4.11.10';
var SHELL_CACHE_PREFIX = 'track-analyzer-shell-';
var SHELL_CACHE = SHELL_CACHE_PREFIX + 'v' + SW_VERSION;
var SHELL_FILES = [
  'index.html',
  'manifest.json',
  'icons/apple-touch-icon.png',
  'css/app.css?v=' + SW_VERSION,
  'js/mediapipe-pose.js?v=' + SW_VERSION,
  'js/mediapipe-draw.js?v=' + SW_VERSION,
  'js/camera-kit.js?v=' + SW_VERSION,
  'js/rig.js?v=' + SW_VERSION,
  'js/app.js?v=' + SW_VERSION,
  'js/dualcam.js?v=' + SW_VERSION,
  'js/update.js?v=' + SW_VERSION,
  'js/ai-knowledge.js?v=' + SW_VERSION,
  'js/knowledge-library.js?v=' + SW_VERSION,
  'js/search.js?v=' + SW_VERSION,
  'js/plan.js?v=' + SW_VERSION,
  'js/ai-analyzer.js?v=' + SW_VERSION,
  'js/compare.js?v=' + SW_VERSION,
  'js/nutrition.js?v=' + SW_VERSION,
  'js/cam-mode.js?v=' + SW_VERSION,
  'js/times.js?v=' + SW_VERSION,
  'js/targets.js?v=' + SW_VERSION,
  'js/footwear.js?v=' + SW_VERSION,
  'js/alternatives.js?v=' + SW_VERSION,
  'js/blockstarts.js?v=' + SW_VERSION,
  'js/progress.js?v=' + SW_VERSION,
  'js/warmup.js?v=' + SW_VERSION,
  'js/measure.js?v=' + SW_VERSION
];
function isStaleShellCache(name) {
  return typeof name === 'string' &&
    name.indexOf(SHELL_CACHE_PREFIX) === 0 && name !== SHELL_CACHE;
}
self.addEventListener('install', function (event) {
  event.waitUntil(
    /* v4.11.3 loop/poison guard: Pages CDN layers can disagree — a
     * new sw.js with a stale version.json/index/assets. Precaching
     * then stores OLD js under NEW ?v= URLs, and cache-first serves
     * that old code as the new version. Only precache when the host
     * version file really reports this worker's version; runtime
     * network-first navigation still fills the shell once fresh. */
    fetch('version.json', { cache: 'no-store' }).then(function (res) {
      return (res && res.ok) ? res.json() : null;
    }).catch(function () { return null; }).then(function (j) {
      if (!j || String(j.version) !== SW_VERSION) return null;
      return caches.open(SHELL_CACHE);
    }).then(function (cache) {
      if (!cache) return null;
      /* Precache fresh (no-store) so a stale CDN/HTTP copy is never
       * stored under the new version's URLs. One missing file must not
       * fail the whole install — online loads are network-first. */
      return Promise.all(SHELL_FILES.map(function (path) {
        return fetch(path, { cache: 'no-store' }).then(function (res) {
          if (!res || !res.ok) return null;
          if (path !== 'index.html') return cache.put(path, res);
          return res.text().then(function (html) {
            if (html.indexOf('?v=' + SW_VERSION) === -1) return null;
            return cache.put(path, new Response(html, {
              status: res.status, headers: res.headers
            }));
          });
        }).catch(function () { /* offline install: shell fills at runtime */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.filter(isStaleShellCache).map(function (name) {
        return caches.delete(name);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});
self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
function isNeverCached(url) {
  return /(^|\/)(version\.json|changelog\.json|sw\.js)$/.test(url.pathname);
}
self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (!req || req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return; /* CDN/API/embeds: untouched */
  if (isNeverCached(url)) return; /* update checks always hit the network */
  if (req.headers && req.headers.get && req.headers.get('range')) return;
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          /* Never cache a stale index under the new shell name. */
          copy.text().then(function (html) {
            if (html.indexOf('?v=' + SW_VERSION) === -1 &&
                html.indexOf("var VERSION = '" + SW_VERSION + "'") === -1) return null;
            return caches.open(SHELL_CACHE).then(function (cache) {
              return cache.put('index.html', new Response(html, {
                status: res.status, headers: res.headers
              }));
            });
          }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return caches.match('index.html', { ignoreSearch: true });
      })
    );
    return;
  }
  if (url.searchParams && url.searchParams.get('v')) {
    /* Versioned asset: exact-URL cache-first, fresh fetch on miss. */
    event.respondWith(
      caches.match(req).then(function (hit) {
        if (hit) return hit;
        return fetch(req, { cache: 'no-store' }).then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(SHELL_CACHE).then(function (cache) {
              return cache.put(req, copy);
            }).catch(function () {});
          }
          return res;
        });
      })
    );
    return;
  }
  /* Everything else same-origin: network-first, cache only as fallback. */
  event.respondWith(
    fetch(req, { cache: 'no-store' }).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(SHELL_CACHE).then(function (cache) {
          return cache.put(req, copy);
        }).catch(function () {});
      }
      return res;
    }).catch(function () { return caches.match(req, { ignoreSearch: true }); })
  );
});
