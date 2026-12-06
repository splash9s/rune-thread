// ==========================================
// BACKGROUND ART DOWNLOAD (Android app only)
// After the game starts, quietly downloads every picture and sound in data/asset-list.json, so screens open at once
// even the first time. The service worker (sw.js) keeps each file on the phone; files it already has cost nothing.
//  - Only in the Android app, only on Wi-Fi (or cable), never with Data Saver on.
//  - Two files at a time, low priority, stops if Wi-Fi goes and goes on when it comes back.
//  - When everything is saved the list's version is remembered, so later starts skip it until the list changes.
// The list is made by tools/build-asset-list.mjs.
// ==========================================
(function () {
    const DONE_KEY = 'rt-asset-list-done';
    const PARALLEL = 2;
    const START_DELAY_MS = 15000; // let the game finish starting first
    let running = false, started = false;

    function onWifi() {
        const c = navigator.connection;
        if (!c || c.saveData) return false;
        return c.type === 'wifi' || c.type === 'ethernet';
    }

    async function run() {
        if (running || !onWifi() || !(navigator.serviceWorker && navigator.serviceWorker.controller)) return;
        running = true;
        try {
            const res = await fetch('data/asset-list.json?t=' + Date.now(), { cache: 'no-store' });
            if (!res.ok) return;
            const list = await res.json();
            if (!list || !Array.isArray(list.files) || localStorage.getItem(DONE_KEY) === list.v) return;
            if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
            const files = list.files.slice();
            let failed = 0;
            const worker = async () => {
                while (files.length) {
                    if (!onWifi()) throw new Error('no wifi');
                    const url = files.shift();
                    try {
                        const r = await fetch(url, { priority: 'low' });
                        if (r.ok) await r.arrayBuffer(); else failed++;
                    } catch (e) { failed++; }
                }
            };
            await Promise.all(Array.from({ length: PARALLEL }, worker));
            if (!failed) localStorage.setItem(DONE_KEY, list.v);
        } catch (e) {
            /* Wi-Fi went or the list could not load: tried again on the next Wi-Fi change or start */
        } finally {
            running = false;
        }
    }

    window.startBackgroundArtDownload = function () {
        if (started || !(typeof isAndroidApp === 'function' && isAndroidApp())) return;
        started = true;
        setTimeout(run, START_DELAY_MS);
        if (navigator.connection && navigator.connection.addEventListener) {
            navigator.connection.addEventListener('change', () => { if (onWifi()) setTimeout(run, 5000); });
        }
    };
})();
