
const CACHE_NAME = "glovexa-v3-cache";

const APP_FILES = [
  "./",
  "./index.html",
  "./manifest.json"
];

// Install and cache the main app files.
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_FILES))
      .catch(error => {
        console.error("Glovexa cache setup failed:", error);
      })
  );

  self.skipWaiting();
});

// Remove old caches.
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    )
  );

  self.clients.claim();
});

// Serve cached app files when offline.
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin
  ) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => {
            cache.put(request, copy);
          });
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then(cached =>
          cached || caches.match("./index.html")
        )
      )
  );
});
