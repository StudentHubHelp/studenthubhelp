/* StudentHubHelp PWA service worker.
   Cache only public same-origin shell assets. Never cache Supabase, auth, account,
   or private API responses. The admin dashboard uses its own scoped service worker. */
const CACHE_NAME = "studenthubhelp-static-v8";
const OFFLINE_URL = "/index.html";
const PUBLIC_OFFLINE_NAVIGATION_PATHS = new Set(["/", OFFLINE_URL]);
const CACHE_FIRST_ASSETS = [
  "/logo-optimized.webp",
  "/icon-192x192.png",
  "/hostel-banner.png",
  "/tiffin-banner.png",
  "/cafe-banner.png",
  "/library-banner.png",
  "/bookstore-banner.png",
  "/assets/css/site-header.css",
  "/assets/css/site-theme.css",
  "/assets/css/homepage.css",
  "/assets/css/resources.css",
  "/assets/premium-location.css",
  "/assets/sikar-premium.css",
  "/chatbot/chatbot.css",
];
const NETWORK_FIRST_ASSETS = [
  "/performance.js",
  "/js/site-header.js",
  "/js/homepage.js",
  "/js/homepage-global-search.js",
  "/js/smart-search-experience.js",
  "/js/nearby-search.js",
  "/js/finder-power-search.js",
  "/js/finder-mobile-nav.js",
  "/js/booking-control.js",
  "/chatbot/chatbot.js",
];
const STATIC_ASSETS = [OFFLINE_URL, ...CACHE_FIRST_ASSETS, ...NETWORK_FIRST_ASSETS];
const SYNC_TAG = "studenthubhelp-refresh-shell";

async function refreshPublicShell() {
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(STATIC_ASSETS.map(async (asset) => {
    try {
      const response = await fetch(asset, { cache: "no-cache" });
      if (response.ok && response.type === "basic") {
        await cache.put(asset, response);
      }
    } catch (_) {
      // Keep the last cached copy when the network is unavailable.
    }
  }));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(async (cache) => {
        // Cache individually so one missing optional asset does not break worker install.
        await Promise.all(STATIC_ASSETS.map(async (asset) => {
          try {
            const response = await fetch(asset);
            if (response.ok && response.type === "basic") await cache.put(asset, response);
          } catch (_) {}
        }));
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith("studenthubhelp-static-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // The admin dashboard has its own, more specific service-worker scope.
  if (url.pathname.startsWith("/admin/")) return;

  // Never cache Supabase, authentication, functions, or API responses.
  if (url.pathname.startsWith("/rest/") || url.pathname.startsWith("/auth/") ||
      url.pathname.startsWith("/functions/") || url.pathname.startsWith("/api/")) return;

  // Public listing snapshots are network-first, with offline cache fallback.
  if (url.pathname === "/data/public-listings.json") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request, { cache: "no-cache" });
        if (response.ok && response.type === "basic") {
          await cache.put("/data/public-listings.json", response.clone());
        }
        return response;
      } catch (_) {
        const cached = await cache.match("/data/public-listings.json");
        return cached || new Response("Public listings are temporarily unavailable.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      }
    })());
    return;
  }

  if (request.mode === "navigate") {
    // Only the public homepage may populate the shared offline navigation shell.
    // Dashboard and authentication pages must never be stored under OFFLINE_URL.
    const isPublicHome = PUBLIC_OFFLINE_NAVIGATION_PATHS.has(url.pathname);
    event.respondWith(
      fetch(request).then(async (response) => {
        if (isPublicHome && response.ok && response.type === "basic") {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(OFFLINE_URL, response.clone());
        }
        return response;
      }).catch(async () => {
        const cached = isPublicHome ? await caches.match(OFFLINE_URL) : null;
        return cached || new Response(
          "You are offline. Reconnect to load this page. The StudentHubHelp homepage may still be available offline.",
          {
            status: 503,
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "Cache-Control": "no-store"
            }
          }
        );
      })
    );
    return;
  }

  // Keep public images and CSS cache-first for fast repeat visits.
  if (CACHE_FIRST_ASSETS.includes(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(url.pathname);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type === "basic") {
        await cache.put(url.pathname, response.clone());
      }
      return response;
    })());
    return;
  }

  // JavaScript is network-first to avoid pinning a visitor to stale application code.
  if (NETWORK_FIRST_ASSETS.includes(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request, { cache: "no-cache" });
        if (response.ok && response.type === "basic") {
          await cache.put(url.pathname, response.clone());
        }
        return response;
      } catch (_) {
        return (await cache.match(url.pathname)) || Response.error();
      }
    })());
  }
});

// Background Sync: refresh the public shell when the browser schedules this tag.
self.addEventListener("sync", (event) => {
  if (event.tag === SYNC_TAG) event.waitUntil(refreshPublicShell());
});

// Periodic Background Sync: browser/permission dependent; refresh only public assets.
self.addEventListener("periodicsync", (event) => {
  if (event.tag === SYNC_TAG) event.waitUntil(refreshPublicShell());
});

// Push: receives notifications from a configured push server/subscription.
self.addEventListener("push", (event) => {
  let data = { title: "StudentHubHelp", body: "You have a new update.", url: "/" };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch (_) {
    if (event.data) data.body = event.data.text();
  }
  const target = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/";
  event.waitUntil(
    self.registration.showNotification(data.title || "StudentHubHelp", {
      body: data.body || "You have a new update.",
      icon: "/icon-192x192.png",
      badge: "/icon-192x192.png",
      data: { url: target }
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data && event.notification.data.url
    ? event.notification.data.url : "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (new URL(client.url).origin === self.location.origin) {
          client.navigate(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
