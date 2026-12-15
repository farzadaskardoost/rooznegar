/* روزنگار — پوسته آفلاین */
"use strict";

const CACHE_PREFIX = "rooznegar-shell-";
const CACHE_NAME = `${CACHE_PREFIX}v22`;
const APP_FILES = [
    "./",
    "./index.html",
    "./css/style.css",
    "./js/script.js",
    "./assets/favicon.svg",
    "./manifest.webmanifest"
];

self.addEventListener("install", event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        await cache.addAll(APP_FILES.map(path => new URL(path, self.registration.scope).href));
        await self.skipWaiting();
    })());
});

self.addEventListener("activate", event => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys
            .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map(key => caches.delete(key)));
        await self.clients.claim();
    })());
});

self.addEventListener("fetch", event => {
    const request = event.request;
    if (request.method !== "GET") return;

    const requestUrl = new URL(request.url);
    if (requestUrl.origin !== self.location.origin) return;

    if (request.mode === "navigate") {
        event.respondWith((async () => {
            try {
                const response = await fetch(request);
                if (response && response.ok) {
                    const cache = await caches.open(CACHE_NAME);
                    await cache.put(new URL("./index.html", self.registration.scope).href, response.clone());
                }
                if (response && response.ok) return response;
                // پاسخ‌های خطای سرور (مانند 500 یا 503) نیز باید به پوسته ذخیره‌شده برگردند.
                const cache = await caches.open(CACHE_NAME);
                const cachedPage = await cache.match(new URL("./index.html", self.registration.scope).href);
                if (cachedPage) return cachedPage;
                return response || new Response("برای نخستین بار باید روزنگار را با اتصال اینترنت باز کنی.", {
                    status: 503,
                    headers: { "Content-Type": "text/plain; charset=utf-8" }
                });
            } catch {
                const cache = await caches.open(CACHE_NAME);
                const cachedPage = await cache.match(new URL("./index.html", self.registration.scope).href);
                if (cachedPage) return cachedPage;
                return new Response("برای نخستین بار باید روزنگار را با اتصال اینترنت باز کنی.", {
                    status: 503,
                    headers: { "Content-Type": "text/plain; charset=utf-8" }
                });
            }
        })());
        return;
    }

    event.respondWith((async () => {
        // فقط کش همین نسخه را بررسی کن؛ کش‌های نامرتبطِ سایر برنامه‌های همین مبدأ نباید پاسخ بدهند.
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
            return await fetch(request);
        } catch {
            return new Response("این منبع در حالت آفلاین در دسترس نیست.", {
                status: 503,
                headers: { "Content-Type": "text/plain; charset=utf-8" }
            });
        }
    })());
});
