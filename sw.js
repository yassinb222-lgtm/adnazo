const CACHE_VERSION = "v3";
const STATIC_CACHE = `adsmarket-static-${CACHE_VERSION}`;
const DYNAMIC_CACHE = `adsmarket-dynamic-${CACHE_VERSION}`;
const API_CACHE = `adsmarket-api-${CACHE_VERSION}`;
const ASSET_CACHE = `adsmarket-assets-${CACHE_VERSION}`;

const STATIC_ASSETS = [
    "/",
    "/index.html",
    "/style.css",
    "/manifest.json",
    "/service-worker.js",
    "/mock-api.js",
    "/src/pwa.js",
    "/assets/icons/icon-192.png",
    "/assets/icons/icon-512.png",
    "/dashboard.html",
    "/messages.html",
    "/search.html",
    "/login.html",
    "/register.html",
    "/brand-directory.html",
    "/brand-profile.html",
    "/details.html",
    "/add-ad.html",
    "/advertiser-dashboard.html",
    "/advertiser-dashboard-v2.html",
    "/pricing.html",
    "/subscription.html",
    "/billing.html",
    "/company-profile-page.html",
    "/market-intelligence.html",
    "/create-ad-system.html",
    "/ad-versions.html",
    "/admin-dashboard.html",
    "/admin-verification-dashboard.html",
    "/advertiser-reputation-display.html",
    "/offline.html"
];

// Install event - cache static assets
self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(STATIC_CACHE).then((cache) => {
            return cache.addAll(STATIC_ASSETS);
        }).then(() => {
            return self.skipWaiting();
        })
    );
});

// Activate event - clean old caches
self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames
                    .filter((name) => {
                        return name.startsWith("adsmarket-") &&
                            name !== STATIC_CACHE &&
                            name !== DYNAMIC_CACHE &&
                            name !== API_CACHE &&
                            name !== ASSET_CACHE;
                    })
                    .map((name) => caches.delete(name))
            );
        }).then(() => {
            return self.clients.claim();
        })
    );
});

// Helper: is this a navigation request for an HTML page?
function isNavigationRequest(request) {
    return request.mode === "navigate" ||
        (request.method === "GET" &&
            request.headers.get("Accept") &&
            request.headers.get("Accept").includes("text/html"));
}

// Helper: is this an API request?
function isApiRequest(url) {
    return url.pathname.startsWith("/api/");
}

// Helper: is this a static asset (image, font, etc.)
function isStaticAsset(url) {
    const ext = url.pathname.split(".").pop().toLowerCase();
    return ["png", "jpg", "jpeg", "gif", "svg", "webp", "ico", "css", "js", "woff", "woff2", "ttf", "eot"].includes(ext);
}

// Network First Strategy (for HTML pages and API calls)
async function networkFirst(request, cacheName) {
    try {
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.ok) {
            const cache = await caches.open(cacheName);
            cache.put(request, networkResponse.clone());
        }
        return networkResponse;
    } catch (error) {
        const cachedResponse = await caches.match(request);
        if (cachedResponse) {
            return cachedResponse;
        }
        // If it's a navigation request, return offline page
        if (isNavigationRequest(request)) {
            const offlineResponse = await caches.match("/offline.html");
            if (offlineResponse) return offlineResponse;
        }
        // For API requests, return mock data instead of failing
        if (isApiRequest(new URL(request.url))) {
            const url = new URL(request.url);
            if (url.pathname.includes("/api/ai-search/trending")) {
                return new Response(JSON.stringify([
                    { query: "هاتف ذكي", count: 1250 },
                    { query: "سيارة", count: 980 },
                    { query: "شقة للبيع", count: 850 },
                    { query: "لابتوب", count: 720 },
                    { query: "أحذية رياضية", count: 640 }
                ]), { headers: { "Content-Type": "application/json" } });
            }
            if (url.pathname.includes("/api/health")) {
                return new Response(JSON.stringify({ status: "ok", service: "adsmarket", timestamp: new Date().toISOString() }), { headers: { "Content-Type": "application/json" } });
            }
            if (url.pathname.includes("/api/stats")) {
                return new Response(JSON.stringify({ ads: 0, brands: 0, products: 0, users: 0 }), { headers: { "Content-Type": "application/json" } });
            }
            // Generic empty response for other API calls
            return new Response(JSON.stringify([]), { headers: { "Content-Type": "application/json" } });
        }
        throw error;
    }
}

// Cache First Strategy (for static assets)
async function cacheFirst(request, cacheName) {
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
        return cachedResponse;
    }
    try {
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.ok) {
            const cache = await caches.open(cacheName);
            cache.put(request, networkResponse.clone());
        }
        return networkResponse;
    } catch (error) {
        // If it's an image, return a placeholder
        if (request.destination === "image") {
            return new Response(
                `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
                    <rect fill="#635BFF" width="200" height="200"/>
                    <text fill="white" font-family="Arial" font-size="16" text-anchor="middle" x="100" y="110">Adnazo</text>
                </svg>`,
                { headers: { "Content-Type": "image/svg+xml" } }
            );
        }
        throw error;
    }
}

// Stale While Revalidate Strategy (for API calls that can be stale)
async function staleWhileRevalidate(request, cacheName) {
    const cache = await caches.open(cacheName);
    const cachedResponse = await cache.match(request);
    const fetchPromise = fetch(request).then((networkResponse) => {
        if (networkResponse && networkResponse.ok) {
            cache.put(request, networkResponse.clone());
        }
        return networkResponse;
    }).catch(() => cachedResponse);
    return cachedResponse || fetchPromise;
}

// Message handler for push notification subscription
self.addEventListener("message", (event) => {
    if (event.data && event.data.type === "SKIP_WAITING") {
        self.skipWaiting();
    }
    if (event.data && event.data.type === "CLEAR_CACHE") {
        caches.delete(STATIC_CACHE);
        caches.delete(DYNAMIC_CACHE);
        caches.delete(API_CACHE);
        caches.delete(ASSET_CACHE);
    }
});

// Fetch event
self.addEventListener("fetch", (event) => {
    const url = new URL(event.request.url);

    // Skip non-GET requests
    if (event.request.method !== "GET") return;

    // Skip cross-origin requests
    if (url.origin !== self.location.origin) return;

    // API requests - DO NOT intercept, let page handle with mock-api.js
    if (isApiRequest(url)) {
        return;
    }

    // Static assets (images, CSS, etc.) - Cache First
    if (isStaticAsset(url)) {
        event.respondWith(cacheFirst(event.request, ASSET_CACHE));
        return;
    }

    // Navigation requests - Network First
    if (isNavigationRequest(event.request)) {
        event.respondWith(networkFirst(event.request, DYNAMIC_CACHE));
        return;
    }

    // Default: Network First
    event.respondWith(networkFirst(event.request, DYNAMIC_CACHE));
});

// Push Notification event
self.addEventListener("push", (event) => {
    let data = {
        title: "Adnazo",
        body: "You have a new notification",
        icon: "/assets/icons/icon-192.png",
        badge: "/assets/icons/icon-192.png",
        vibrate: [200, 100, 200],
        data: {
            url: "/",
            dateOfArrival: Date.now()
        },
        actions: [
            { action: "open", title: "Open" },
            { action: "close", title: "Dismiss" }
        ]
    };

    if (event.data) {
        try {
            const parsed = event.data.json();
            data = { ...data, ...parsed };
        } catch (e) {
            data.body = event.data.text();
        }
    }

    event.waitUntil(
        self.registration.showNotification(data.title, {
            body: data.body,
            icon: data.icon,
            badge: data.badge,
            vibrate: data.vibrate,
            data: data.data,
            actions: data.actions,
            tag: data.tag || "default",
            renotify: data.renotify || false,
            requireInteraction: true,
            silent: false
        })
    );
});

// Notification click event
self.addEventListener("notificationclick", (event) => {
    event.notification.close();

    const url = event.notification.data?.url || "/";

    if (event.action === "close") return;

    event.waitUntil(
        clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
            for (const client of clientList) {
                if (client.url === url && "focus" in client) {
                    return client.focus();
                }
            }
            if (clients.openWindow) {
                return clients.openWindow(url);
            }
        })
    );
});

// Periodic sync for background updates
self.addEventListener("periodicsync", (event) => {
    if (event.tag === "update-content") {
        event.waitUntil(
            caches.open(API_CACHE).then((cache) => {
                // Refresh key API endpoints
                const urls = [
                    "/api/ads?limit=10",
                    "/api/categories",
                    "/api/brands"
                ];
                return Promise.all(
                    urls.map((url) =>
                        fetch(url).then((res) => {
                            if (res.ok) cache.put(url, res);
                        }).catch(() => {})
                    )
                );
            })
        );
    }
});