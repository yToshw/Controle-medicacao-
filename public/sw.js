const CACHE_NAME = "fazenda-shell-v2";

const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/icons/icon.svg",
  "/icons/apple-touch-icon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/css/styles.css",
  "/js/api.js",
  "/js/app.js",
  "/js/clinical-data.js",
  "/js/offline.js",
  "/js/utils.js",
  "/js/viability-calc.js",
  "/js/vision-scanner.js",
  "/js/voice-call.js",
  "/js/views/finance.js",
  "/js/views/herd.js",
  "/js/views/history.js",
  "/js/views/meds.js",
  "/js/views/protocols.js",
  "/js/views/reference.js",
  "/js/views/sanitary.js",
  "/js/views/viability.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

async function fetchWithTimeout(request, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Nunca intercepta/cacheia respostas da API no Service Worker;
  // os dados estruturados são persistidos pela camada offline do app.
  if (url.pathname.startsWith("/api/")) return;

  // Navegação HTML: network-first com timeout curto para abrir rápido mesmo em sinal fraco ou offline
  if (request.mode === "navigate" || url.pathname === "/" || url.pathname === "/index.html") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          const fresh = await fetchWithTimeout(request, 3500);
          if (fresh && fresh.ok) {
            cache.put("/index.html", fresh.clone()).catch(() => {});
          }
          return fresh;
        } catch {
          const cached = (await cache.match("/index.html")) || (await cache.match("/"));
          if (cached) return cached;
          return new Response("Aplicativo offline sem cache local. Conecte uma vez à internet.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }
      })()
    );
    return;
  }

  // Arquivos estáticos (CSS, JS, ícones, manifest): cache-first com atualização em segundo plano
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      const networkPromise = fetch(request)
        .then((res) => {
          if (res && res.ok) {
            cache.put(request, res.clone()).catch(() => {});
          }
          return res;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }

      const fresh = await networkPromise;
      if (fresh) return fresh;

      return new Response("", { status: 504, statusText: "Offline" });
    })()
  );
});
