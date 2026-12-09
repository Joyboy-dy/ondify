/*
 * Ondify's service worker, written by hand (vite-plugin-pwa does not fit TanStack Start).
 * It plays downloaded tracks from Cache Storage and, without network, opens the Hors ligne page
 * kept by the app (features/offline/downloads.ts fills both caches; the names must match).
 */
const SHELL = "ondify-shell";
const DOWNLOADS = "ondify-downloads";
const OFFLINE_PAGE = "/hors-ligne";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") event.respondWith(page(request, url));
  else if (/^\/api\/tracks\/[^/]+\/audio$/.test(url.pathname)) event.respondWith(audio(request));
  else if (/^\/api\/tracks\/[^/]+\/lyrics$/.test(url.pathname)) event.respondWith(lyrics(request));
  else if (url.pathname.startsWith("/api/images/"))
    event.respondWith(cachedFirst(DOWNLOADS, request));
  else if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/fonts/"))
    event.respondWith(cachedFirst(SHELL, request));
});

/** Without network, any page leads to the Hors ligne page, if the app kept one. */
async function page(request, url) {
  try {
    return await fetch(request);
  } catch (error) {
    const kept = await caches.match(OFFLINE_PAGE, { cacheName: SHELL });
    if (!kept) throw error;
    return url.pathname === OFFLINE_PAGE ? kept : Response.redirect(OFFLINE_PAGE, 302);
  }
}

async function cachedFirst(cacheName, request) {
  return (await caches.match(request.url, { cacheName })) ?? fetch(request);
}

/** Lyrics change when an admin edits them: the network first, the downloaded copy without it. */
async function lyrics(request) {
  const cache = await caches.open(DOWNLOADS);
  try {
    const response = await fetch(request);
    if (response.ok && (await cache.match(request.url)))
      await cache.put(request.url, response.clone());
    return response;
  } catch (error) {
    const kept = await cache.match(request.url);
    if (!kept) throw error;
    return kept;
  }
}

/** A downloaded track, cut to the range the audio element asks for, as the server would. */
async function audio(request) {
  const kept = await caches.match(request.url, { cacheName: DOWNLOADS });
  if (!kept) return fetch(request);
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (!range || (!range[1] && !range[2])) return kept;
  const file = await kept.blob();
  const size = file.size;
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  return new Response(file.slice(start, end + 1), {
    status: 206,
    headers: {
      "Content-Type": kept.headers.get("Content-Type") ?? "audio/mp4",
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Content-Length": String(end - start + 1),
      "Accept-Ranges": "bytes",
    },
  });
}
