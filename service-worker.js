const CACHE_NAME = "ads-market-v1";

const urlsToCache = [
  "/",
  "/index.html",
  "/style.css",
  "/app.js"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(urlsToCache))
  );
});

self.addEventListener("fetch", event => {
  // Don't cache API requests - always fetch from network
  if (event.request.url.includes("/api/")) {
    event.respondWith(
      fetch(event.request).catch(() => {
        // Return a safe fallback response instead of failing
        return new Response(JSON.stringify({ error: "Network unavailable" }), {
          status: 503,
          headers: { "Content-Type": "application/json" }
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request)
      .then(response => {
        // Only return cached response if it's valid (not a 404)
        if (response && response.ok) {
          return response;
        }
        return fetch(event.request).then(networkResponse => {
          // Only cache successful responses
          if (networkResponse && networkResponse.ok) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then(cache => {
              cache.put(event.request, responseClone);
            });
          }
          return networkResponse;
        }).catch(() => {
          // Return cached response as fallback if network fails
          return response || new Response("Offline", { status: 503 });
        });
      })
  );
});