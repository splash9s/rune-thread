// ==========================================
// RUNE THREAD - SERVICE WORKER (registered at the end of index.html)
// Faster starts (above all in the Android app) and a proper offline screen.
//  - The game page (/): network first, so updates arrive as before; the saved copy is used only when the
//    network is very slow. With no connection at all, offline.html is shown.
//  - Code and data with ?v= in the URL (js/, data/, css/): kept by version. A new ?v= is a new file,
//    so pushing an update still loads it at once; older versions of the same file are deleted.
//  - Pictures and sounds (assets/, sound/): shown from the phone straight away, refreshed in the
//    background, so a changed picture shows on the next start.
//  - Other sites (Supabase, Google, Turnstile, fonts), POST requests and audio range requests are not touched.
// Bump VERSION only to throw away every saved file (e.g. after a big art change); normal updates do not need it.
// ==========================================
const VERSION = 'rt-sw-2';
const PAGES = VERSION + '-pages';   // the game page + offline screen
const CODE = VERSION + '-code';     // ?v= versioned js / css / data
const MEDIA = VERSION + '-media';   // assets/ and sound/
const OFFLINE_URL = '/offline'; // the host serves offline.html at /offline (offline.html redirects there)
const OFFLINE_FILES = [OFFLINE_URL, '/assets/cha/page/rune_thread_logo_v3_q85.webp', '/assets/app/icon-192.png'];
const PAGE_TIMEOUT_MS = 6000; // slower than this: use the saved game page (the fresh one is still saved for next time)

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(PAGES).then((c) => c.addAll(OFFLINE_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keep = [PAGES, CODE, MEDIA];
        for (const k of await caches.keys()) if (!keep.includes(k)) await caches.delete(k);
        if (self.registration.navigationPreload) { try { await self.registration.navigationPreload.enable(); } catch (e) { } }
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    if (req.headers.has('range')) return; // music streams in parts; the browser's own cache handles it

    if (req.mode === 'navigate') {
        if (url.pathname === '/' || url.pathname === '/index.html') event.respondWith(gamePage(event));
        else event.respondWith(fetch(req).catch(() => offlinePage()));
        return;
    }
    const p = url.pathname;
    if (url.searchParams.has('v') && (/^\/(js|data|css)\//.test(p) || p === '/style.css')) {
        event.respondWith(versioned(req, url));
    } else if (/^\/(assets|sound)\//.test(p)) {
        event.respondWith(media(event, req));
    }
});

// A real file, not the host's index.html answer for a missing path
function goodFile(res) {
    return res && res.ok && res.type === 'basic' && !(res.headers.get('content-type') || '').includes('text/html');
}

async function offlinePage() {
    return (await caches.match(OFFLINE_URL)) || new Response('Rune Thread needs an internet connection.', { status: 503, headers: { 'content-type': 'text/plain' } });
}

// The game page: always try the network; one saved copy (query dropped, e.g. ?src=android) for offline and slow starts
async function gamePage(event) {
    const cache = await caches.open(PAGES);
    const fresh = (async () => {
        const res = (await event.preloadResponse) || await fetch(event.request);
        if (res && res.ok && (res.headers.get('content-type') || '').includes('text/html')) await cache.put('/', res.clone());
        return res;
    })();
    event.waitUntil(fresh.catch(() => { }));
    const saved = await cache.match('/');
    if (!saved) return fresh.catch(() => offlinePage());
    const timeout = new Promise((resolve) => setTimeout(() => resolve(null), PAGE_TIMEOUT_MS));
    try {
        return (await Promise.race([fresh, timeout])) || saved;
    } catch (e) {
        // No connection at all: the offline screen (the game needs the internet for cloud saves)
        return offlinePage();
    }
}

// ?v= files never change: saved copy first; when a new version is saved, older versions of that file are removed
async function versioned(req, url) {
    const cache = await caches.open(CODE);
    const hit = await cache.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (goodFile(res)) {
        await cache.put(req, res.clone());
        for (const k of await cache.keys()) {
            const u = new URL(k.url);
            if (u.pathname === url.pathname && u.search !== url.search) await cache.delete(k);
        }
    }
    return res;
}

// Pictures and sounds: saved copy at once; a copy older than MEDIA_RECHECK_MS is re-checked in the background
// for next time (so a start does not send hundreds of requests, but a changed picture still shows within hours)
const MEDIA_RECHECK_MS = 6 * 3600 * 1000;
async function media(event, req) {
    const cache = await caches.open(MEDIA);
    const hit = await cache.match(req);
    const update = () => fetch(req).then(async (res) => {
        if (goodFile(res)) {
            // stamp when it was saved (the server's Date can be old when the browser cache answered)
            const h = new Headers(res.headers);
            h.set('x-rt-saved', String(Date.now()));
            const body = await res.clone().blob();
            await cache.put(req, new Response(body, { status: res.status, statusText: res.statusText, headers: h }));
        }
        return res;
    });
    if (hit) {
        const saved = Number(hit.headers.get('x-rt-saved')) || 0;
        if (Date.now() - saved > MEDIA_RECHECK_MS) event.waitUntil(update().catch(() => { }));
        return hit;
    }
    return update();
}
