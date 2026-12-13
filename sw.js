/* Void service worker: offline app shell only.
   Never caches audio, the track list or anything from another origin (Supabase, R2, Worker).
   Bump VERSION when you change index.html, so installed copies update. */
var VERSION = "void-v4";
var SHELL = ["./", "index.html", "privacy.html", "about.html", "credits.html", "credits.json", "void-bg.js", "pace-wing.png", "pace-logo.png", "404.html", "manifest.json", "icon-192.png", "icon-512.png", "favicon.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) { return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); })); })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;   // other origins: untouched
  if (req.headers.has("range")) return;                                      // media requests: untouched
  if (url.pathname.endsWith("/admin.html") || url.pathname === "/admin.html") return; // admin always live
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then(function (r) { var copy = r.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); return r; })
        .catch(function () { return caches.match(req).then(function (m) { return m || caches.match("index.html"); }); })
    );
    return;
  }
  if (url.pathname.endsWith(".json")) {                                       // data files: always try fresh first
    e.respondWith(
      fetch(req).then(function (r) { if (r && r.ok) { var copy = r.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); } return r; })
        .catch(function () { return caches.match(req); })
    );
    return;
  }
  e.respondWith(
    caches.match(req).then(function (m) {
      var net = fetch(req).then(function (r) { if (r && r.ok) { var copy = r.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); } return r; }).catch(function () { return m; });
      return m || net;
    })
  );
});
