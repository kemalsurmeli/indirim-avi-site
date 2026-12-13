// Uygulama kabuğunu önbelleğe alır; GitHub verisi her zaman ağdan gelir.
const CACHE = "indirim-avi-v18";
const SHELL = ["./", "index.html", "style.css?v=18", "landing.css?v=18", "app.js?v=18", "landing.js?v=18", "stores.js?v=18", "kombin.js?v=18", "vendor/supabase.js", "gizlilik.html", "fonts/Geist-Variable.woff2", "fonts/GeistMono-Variable.woff2", "manifest.webmanifest",
  "icons/icon-192.png?v=18", "icons/icon-512.png?v=18", "icons/favicon.png?v=18"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // Ağ öncelikli: yeni sürüm hemen gelsin, çevrimdışıyken önbellekten açılsın
  e.respondWith(
    fetch(e.request, { cache: "no-cache" }).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
