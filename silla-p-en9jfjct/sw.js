/* 경주 신라 탐험대 부모용 PWA — Service Worker
 * 전략: 프리캐시 + cache-first (GET · 동일 origin) → 완전 오프라인 동작
 *       외부 도메인(Firebase RTDB 등) 요청은 가로채지 않고 네트워크로 그대로 통과 (캐시 안 함)
 */
const CACHE_NAME = "silla-parent-v2";
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) {
        return cache.addAll(PRECACHE_URLS.map(function (u) {
          return new Request(u, { cache: "reload" });
        }));
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(
          keys
            .filter(function (k) { return k !== CACHE_NAME; })
            .map(function (k) { return caches.delete(k); })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener("fetch", function (event) {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // Firebase RTDB 등 외부 도메인 요청은 캐시하지 않고 네트워크로 그대로 통과
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(function (cache) {
      // 1) 캐시 우선 (cache-first)
      return cache.match(req, { ignoreSearch: true }).then(function (cached) {
        if (cached) return cached;

        // 2) 캐시에 없으면 네트워크에서 받아 캐시에 저장
        return fetch(req).then(function (res) {
          if (res && res.ok && res.type === "basic") {
            cache.put(req, res.clone());
          }
          return res;
        }).catch(function () {
          // 3) 오프라인 폴백: 페이지 이동 요청이면 index.html 반환
          if (req.mode === "navigate") {
            return cache.match("./index.html").then(function (fallback) {
              return fallback || cache.match("./");
            });
          }
          return new Response("", { status: 504, statusText: "Offline" });
        });
      });
    })
  );
});
