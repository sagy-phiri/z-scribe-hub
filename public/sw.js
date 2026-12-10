const CACHE = "zscribe-shell-v2";
const APP_SHELL = ["/", "/manifest.webmanifest", "/favicon-32.png", "/app-icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))));
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.pathname.startsWith("/rest/") || url.pathname.startsWith("/auth/")) return;
  if (request.destination === "document") {
    event.respondWith(fetch(request).catch(() => caches.match("/")));
  } else if (request.destination === "image" || request.destination === "script" || request.destination === "style") {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(request, copy));
      return response;
    })));
  }
});
