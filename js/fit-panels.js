// First-play screens (sign-in, character select) are normal page layout, not a 1920x1080 stage.
// On short screens (a phone held sideways is only ~350-420 px tall) they would overflow,
// so each panel is shrunk with CSS zoom until it fits the window. Big screens keep zoom 1.
// Android app only (js/platform.js): the website is unchanged.
(function () {
    if (typeof isAndroidApp !== 'function' || !isAndroidApp()) return; // Android app only; the website keeps its layout
    // [view id, panel id, space kept free above + below the panel in CSS px]
    const PANELS = [
        ['view-signin', 'signin-fit', 24],
        ['view-name-select', 'name-fit', 0] // space taken from the view's own padding (under the login bar)
    ];

    function fitOne(viewId, panelId, freeY) {
        const view = document.getElementById(viewId), panel = document.getElementById(panelId);
        if (!view || !panel || view.classList.contains('hidden')) return;
        panel.style.zoom = '';
        if (viewId === 'view-name-select') view.style.paddingBottom = '';
        const h = panel.scrollHeight, w = panel.scrollWidth;
        if (!h || !w) return;
        if (!freeY) { const cs = getComputedStyle(view); freeY = parseFloat(cs.paddingTop) + 8; }
        const s = Math.min(1, (window.innerHeight - freeY) / h, (window.innerWidth - 16) / w);
        if (s < 0.99) panel.style.zoom = String(Math.max(0.4, s));
        if (viewId === 'view-name-select') {
            // Less bottom padding when shrunk, so the panel sits fully on screen
            view.style.paddingBottom = s < 0.99 ? '8px' : '';
        }
    }

    let queued = false;
    function fitAll() {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
            queued = false;
            PANELS.forEach(p => fitOne(p[0], p[1], p[2]));
        });
    }
    window.fitFirstPlayPanels = fitAll;

    window.addEventListener('resize', fitAll);
    window.addEventListener('orientationchange', () => setTimeout(fitAll, 300));
    // Re-fit when a screen is shown, and when its pictures finish loading (they change the panel height)
    const mo = new MutationObserver(fitAll);
    PANELS.forEach(([viewId, panelId]) => {
        const view = document.getElementById(viewId);
        if (view) mo.observe(view, { attributes: true, attributeFilter: ['class'] });
        const panel = document.getElementById(panelId);
        if (panel) panel.querySelectorAll('img').forEach(img => { if (!img.complete) img.addEventListener('load', fitAll); });
    });
    // The Turnstile check is added into the sign-in panel later
    const ts = document.getElementById('turnstile-box');
    if (ts) new MutationObserver(fitAll).observe(ts, { childList: true, subtree: true });
    // The stat rows on the character screen are built when the screen opens
    const rows = document.getElementById('create-stat-rows');
    if (rows) new MutationObserver(fitAll).observe(rows, { childList: true });
    fitAll();
})();
