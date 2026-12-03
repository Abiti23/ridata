// Ridata service worker: notification clicks + offline app shell.
// The app shell (index.html + sw.js) is cached on install so the app
// page itself loads with no internet. Chat still needs internet — only
// the page is served from the cache. The cache name is the version, so
// an update replaces the old shell.
var RIDATA_CACHE = "ridata-shell-v0832";
var SHELL_URLS = ["/", "/index.html", "/sw.js"];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(RIDATA_CACHE).then(function (cache) {
      return cache.addAll(SHELL_URLS);
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== RIDATA_CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  var url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  // Navigation requests are network-first with cache fallback, so a new
  // shell loads promptly after a deploy; the app still works offline
  // from the cache when the network is down.
  if (url.pathname === "/" || url.pathname === "/index.html") {
    e.respondWith(
      fetch(e.request).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(RIDATA_CACHE).then(function (cache) { cache.put(e.request, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
          return hit || caches.match("/index.html");
        });
      })
    );
    return;
  }
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(e.request).then(function (res) {
        if (res && res.ok && (url.pathname === "/" || url.pathname === "/index.html" || url.pathname === "/sw.js")) {
          var copy = res.clone();
          caches.open(RIDATA_CACHE).then(function (cache) { cache.put(e.request, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match("/index.html");
      });
    })
  );
});

self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) { if ("focus" in list[i]) return list[i].focus(); }
    if (self.clients.openWindow) return self.clients.openWindow("./");
  }));
});
