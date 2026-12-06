// ==========================================
// TOWN (HAVEN OF DAWN) ART PAGE
// Scales the 1920x1080 art stage to fit the window, handles press states,
// runs the hero idle loop, and opens the existing screens from the buttons.
// ==========================================

(function () {
    const stage = document.getElementById('town-stage');
    const inner = stage ? stage.querySelector('.ts-inner') : null;
    if (!stage || !inner) return;

    // Scale the stage to the width of the Haven view
    // Fit the whole 1920x1080 art inside the window (contain), centered.
    // Each stage declares its design size in data-w / data-h (default 1920x1080).
    function fitStage(st) {
        const inn = st.querySelector('.ts-inner');
        const W = Number(st.dataset.w) || 1920, H = Number(st.dataset.h) || 1080;
        // Size of the screen the stage sits in: the full-screen view around it when it is showing. In the Android app
        // (which also uses the camera notch side) the window sizes can be smaller than that view, which left the
        // battle a dark strip on the right. Hidden views fall back to the window size.
        const de = document.documentElement;
        const host = st.parentElement;
        const hr = host && host.offsetWidth ? host.getBoundingClientRect() : null;
        const vw = hr && hr.width > 0 ? hr.width : Math.max(window.innerWidth, de.clientWidth || 0);
        const vh = hr && hr.height > 0 ? hr.height : Math.max(window.innerHeight, de.clientHeight || 0);
        const s = Math.min(vw / W, vh / H);
        if (!inn || !s) return;
        // data-fill stages stretch to the full window width. The scene is moved right by half the extra width (--cx)
        // so it sits in the middle; the battle's left panels and right buttons are moved back out to the edges by CSS
        // (.cs-left / .cs-right / .cs-wide in index.html)
        const DW = st.dataset.fill ? Math.max(W, vw / s) : W;
        const cx = Math.round((DW - W) / 2);
        inn.style.transform = cx ? `scale(${s}) translateX(${cx}px)` : `scale(${s})`;
        inn.style.setProperty('--cx', cx + 'px');
        inn.style.width = DW + 'px';
        st.dataset.dw = DW;
        st.style.width = (DW * s) + 'px';
        st.style.height = (H * s) + 'px';
        // Pages narrower than the screen: the side space shows the page's own background, blurred (CSS .side-fill)
        if (host && host.classList.contains('art-screen') && host.id !== 'view-combat' && host.id !== 'view-town') sideBg(host, st);
        if (st.id === 'combat-stage') {
            // keep the art layers as wide as the stage when the window changes size (3D art has 64px spare on each side)
            const bgEl = document.getElementById('earth-bg');
            const is3d = bgEl && bgEl.classList.contains('earth3d-far');
            ['earth-bg', 'earth-base', 'earth-fg'].forEach(id => { const el = document.getElementById(id); if (el) el.style.width = (DW + (is3d ? 128 : 0)) + 'px'; });
        }
    }
    // The side space beside the art shows the picture on screen: the page background, or on the tent page the
    // lit tent picture that covers it (the base is the dark "lights off" tent). renderCharLights calls this again.
    function sideBg(host, st) {
        const lit = Array.from(st.querySelectorAll('.tent-light')).find(el => el.style.opacity === '1');
        const bg = lit || st.querySelector('.ts-bg');
        const src = bg && (bg.currentSrc || bg.getAttribute('src'));
        if (!src || src.startsWith('data:')) return;
        // only when missing: adding a class that is already there still counts as a change for the
        // MutationObserver below, which would re-fit, add it again... and freeze the page
        if (!host.classList.contains('side-fill')) host.classList.add('side-fill');
        const v = `url("${src}")`;
        if (host.style.getPropertyValue('--side-bg') !== v) host.style.setProperty('--side-bg', v);
    }
    window.refreshSideBg = function (hostId) {
        const host = document.getElementById(hostId);
        const st = host && host.querySelector('.town-stage');
        if (st && host.classList.contains('side-fill')) sideBg(host, st);
    };
    // Width of the combat stage in design pixels (used to stretch the 3D earth layers)
    window.earthStageWidth = function () {
        const st = document.getElementById('combat-stage');
        return Number(st && st.dataset.dw) || 1920;
    };
    function fitTown() {
        document.querySelectorAll('.town-stage').forEach(fitStage);
    }
    window.addEventListener('resize', fitTown);
    window.addEventListener('orientationchange', () => setTimeout(fitTown, 300));
    if (window.visualViewport) visualViewport.addEventListener('resize', fitTown);
    // the app's screen size can settle after start (full screen, notch side) without a resize event
    window.addEventListener('load', () => { setTimeout(fitTown, 300); setTimeout(fitTown, 1500); });
    // re-fit a screen when it opens (a view shows when its "hidden" class goes)
    if (window.MutationObserver) {
        // only when "hidden" was just removed (a screen opened), never for other class changes
        const wasHidden = (v) => /(^|\s)hidden(\s|$)/.test(v || '');
        const mo = new MutationObserver((list) => {
            if (list.some(m => wasHidden(m.oldValue) && !m.target.classList.contains('hidden') && m.target.querySelector('.town-stage'))) fitTown();
        });
        document.querySelectorAll('.town-stage').forEach(st => { if (st.parentElement) mo.observe(st.parentElement, { attributes: true, attributeFilter: ['class'], attributeOldValue: true }); });
    }
    fitTown();

    // Button actions. Mail opens the Quests & Mail screen. Setting opens the Setting page.
    const TOWN_ACTIONS = {
        friend:     () => switchView('friend'),
        events:     () => switchView('events'),
        diamond:    () => switchView('diamond'),
        mail:       () => switchView('quests'),
        setting:    () => { switchView('setting'); refreshBindEmail(); },
        character:  () => switchView('character'),
        shop:       () => switchView('shop'),
        market:     () => switchView('market'),
        blacksmith: () => switchView('blacksmith'),
        expedition: () => switchView('expeditions'),
        vip:        () => switchView('vip'),
        tower:      () => switchView('tower'),
    };

    inner.querySelectorAll('.ui[data-action]').forEach(el => {
        const img = el.querySelector('img');
        if (!img) return;
        const normal = img.getAttribute('src');
        const pressed = normal.replace(/_q85\.webp$/, 'press_q85.webp');
        // Buttons marked data-press="none" have no press picture and keep their own frames
        const swap = el.dataset.press !== 'none';
        // Show the press image while the pointer is down
        // Hover shows the press image too (mouse over), click/tap shows it while held
        if (swap) {
            el.addEventListener('pointerenter', () => { img.src = pressed; });
            el.addEventListener('pointerdown', () => { img.src = pressed; });
            el.addEventListener('pointerup', () => { img.src = normal; });
            el.addEventListener('pointerleave', () => { img.src = normal; });
            el.addEventListener('pointercancel', () => { img.src = normal; });
        }
        el.addEventListener('click', () => {
            const fn = TOWN_ACTIONS[el.dataset.action];
            if (fn) fn();
        });
    });

    // Hero idle: one base frame with the CSS idle effect (class player-idle on #town-hero)

    // ---- Campaign map (Expedition Gates) ----
    window.openCampaignPath = function (path) {
        if (typeof selectCampaignPath === 'function') selectCampaignPath(path);
        document.getElementById('campaign-panel')?.classList.remove('hidden');
    };
    window.closeCampaignPanel = function () {
        document.getElementById('campaign-panel')?.classList.add('hidden');
    };
    // Clicking anywhere outside the campaign window closes it (map nodes still open their path)
    document.addEventListener('pointerdown', function (e) {
        const panel = document.getElementById('campaign-panel');
        if (!panel || panel.classList.contains('hidden')) return;
        if (panel.contains(e.target)) return;
        if (e.target.closest && e.target.closest('.expo-node')) return;
        window.closeCampaignPanel();
    }, true);
    window.onFinalNode = function () {
        if (typeof isFinalMapUnlocked === 'function' && !isFinalMapUnlocked()) {
            showFloatNotice('Clear the Fire, Ice, Earth and Wind paths first.');
            return;
        }
        startExpedition('campaign', { final: true });
    };
    window.updateExpoNodes = function () {
        const f = document.getElementById('expo-node-final');
        if (f && typeof isFinalMapUnlocked === 'function') f.classList.toggle('locked', !isFinalMapUnlocked());
    };
    // Return buttons: show the press image while the mouse is over them
    document.querySelectorAll('img[src$="returnbutton_q85.webp"], img[src$="smallretunbutton_q85.webp"]').forEach(img => {
        const normal = img.getAttribute('src');
        const pressed = normal.replace(/(returnbutton|smallretunbutton)_q85\.webp$/, '$1press_q85.webp');
        const host = img.parentElement;
        host.addEventListener('pointerenter', () => { img.src = pressed; });
        host.addEventListener('pointerleave', () => { img.src = normal; });
    });
})();
