/* DrawNigh — service worker for the web build.

   Cache name discipline, carried from the v1.0.9 web build and from Order My
   Steps' oms-vN: BUMP THE NUMBER on every build that changes any file listed
   below. A failed upload and a stale cache look identical from the phone, and
   the number is what separates them.

   drawnigh-v1 → first web build, 6 Sep 2026
   drawnigh-v2 → 44px header buffer
   drawnigh-v3 → 84px header buffer + Quick access
   drawnigh-v4 → Web 1.1.4 — The Secret Place, reading aloud, seasons, the
                 square, and the long press that holds the screen light.
   drawnigh-v5 → Web 1.1.4 (NLT) — the New Living Translation, fetched a
                 chapter at a time from Tyndale. NOTE: the fetch handler below
                 already ignores every address that is not this site's own, so
                 api.nlt.to passes straight through and is never cached. That
                 is deliberate: Scripture borrowed over a connection is not
                 ours to keep on the phone.
   drawnigh-v6 → Web 1.1.4 (NLT) — the version is now named in every request
                 to Tyndale. Without it their server answered this key with the
                 SPANISH Bible, and the verses arrived in Spanish.
   drawnigh-v8 → Web 1.1.6 — the fixes after the 1.1.5 hand test (Decisions
                 253–263): a room brought from sync, the filing box, and
                 squares that carry a locked room correctly.
   drawnigh-v10 → Web 1.1.8 — Tithe of the Day (Decisions 274–331, 335–336).
   drawnigh-v9 → Web 1.1.7 — sync open to every reader, after Google's
                 approval; the add-on's sign-in page moved to counselofgod.org.
   drawnigh-v7 → Web 1.1.5 — the Secret Place locked on the phone, the spare
                 key, sync with the reader's own Google Drive (hidden until
                 Google approves), and the add-on's carries. sync.js joins the
                 list. Google's addresses are not this site's own, so the fetch
                 handler below passes them straight through and never caches
                 them — a sign-in or a Drive copy is never kept here.
*/
/* drawnigh-v11 → Web 1.1.10 — five Bibles (the BSB is fetched quietly after
                 the first open and kept here; the NLT, NKJV and AMP come from
                 API.Bible and, being another site's, pass straight through and
                 are never cached by this worker), the whole chapter, share,
                 Repair the Breach, 90/180 Days, text size, the reader count,
                 and the move to drawnigh.counselofgod.org. */
// 1.1.10 rebuild (r4h8, r6k3): moved on from v11, so no copy of b7q2's files is ever kept.
var CACHE = 'drawnigh-v13';
var FILES = [
  '.',
  'index.html',
  'app.css',
  'app.js',
  'engine.js',
  'sync.js',
  'qrcode.js',
  'jsqr.js',
  'bible.json',
  'notes.json',
  'manifest.webmanifest',
  'icons/icon-48.png',
  'icons/icon-96.png',
  'icons/icon-128.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(FILES); })
          .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return (k === CACHE) ? null : caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* Stale-while-revalidate: the page opens instantly from the cache and the
   fresh copy is fetched behind it for next time. Only same-origin GETs — a
   reading app has nothing else to serve. */
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.match(e.request).then(function (hit) {
      var live = fetch(e.request).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || live;
    })
  );
});
