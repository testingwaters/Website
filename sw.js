const CACHE_NAME = "tw-shell-v1";
const SHELL_URLS = [
  "./",
  "./index.html",
  "./styles.css",
  "./assets/chat.css",
  "./assets/chat.js",
  "./scripts/events.js",
  "./data/disciplines.js",
  "./data/disciplines-content.json",
  "./generated/studio-kb.json",
  "./Images/icon-192.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for same-origin assets so updates appear immediately; fallback to cache offline
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && !/\.(mp4|webm|mov|glb|gltf|pdf)$/i.test(url.pathname)) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
